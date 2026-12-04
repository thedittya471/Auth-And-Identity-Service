import { createPrivateKey, generateKeyPairSync, type KeyObject } from 'node:crypto';

import { eq, inArray, sql } from 'drizzle-orm';
import type { JWK } from 'jose';

import { config } from '../config.js';
import { db, type DbOrTx } from '../db/client.js';
import { signingKeys } from '../db/schema.js';
import { logger } from '../logger.js';
import { audit } from './audit.js';
import { decrypt, encrypt, randomToken } from './crypto.js';

type SigningKey = { kid: string; privateKey: KeyObject };

// Re-read the active key from the database at most every 30 seconds.
const ACTIVE_KEY_CACHE_MS = 30_000;

let cachedKey: { key: SigningKey; loadedAt: number } | null = null;

/** Creates a new Ed25519 key pair. Returns false if a key with that status already exists. */
export async function createSigningKey(
  status: 'active' | 'next',
  client: DbOrTx = db,
): Promise<boolean> {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const kid = randomToken(16);

  const publicJwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'EdDSA', use: 'sig' };
  const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();

  const inserted = await client
    .insert(signingKeys)
    .values({
      kid,
      alg: 'EdDSA',
      publicJwk: publicJwk as JWK,
      privateKeyEnc: encrypt(privatePem),
      status,
      activatedAt: status === 'active' ? new Date() : null,
    })
    .onConflictDoNothing() // the partial unique index allows only one active / one next key
    .returning({ kid: signingKeys.kid });

  return inserted.length > 0;
}

function findActiveKey() {
  return db.select().from(signingKeys).where(eq(signingKeys.status, 'active')).limit(1);
}

/** The key new tokens are signed with. Creates the very first key if none exists. */
export async function getActiveSigningKey(): Promise<SigningKey> {
  if (cachedKey && Date.now() - cachedKey.loadedAt < ACTIVE_KEY_CACHE_MS) {
    return cachedKey.key;
  }

  let [row] = await findActiveKey();

  if (!row) {
    await createSigningKey('active');
    [row] = await findActiveKey();
  }

  const key = { kid: row.kid, privateKey: createPrivateKey(decrypt(row.privateKeyEnc)) };
  cachedKey = { key, loadedAt: Date.now() };

  return key;
}

/** Public keys services may see: upcoming, current and recently replaced. */
export async function getPublicJwks(): Promise<{ keys: JWK[] }> {
  const rows = await db
    .select({ publicJwk: signingKeys.publicJwk })
    .from(signingKeys)
    .where(inArray(signingKeys.status, ['next', 'active', 'retiring']));

  return { keys: rows.map((row) => row.publicJwk) };
}

export function clearSigningKeyCache(): void {
  cachedKey = null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAINTENANCE_INTERVAL_MS = 30_000;
const KEY_MAINTENANCE_LOCK_ID = 727274; // any fixed number, used as a Postgres lock name

/** Starts a rotation now: creates the "next" key. False if one is already waiting. */
export async function requestKeyRotation(): Promise<boolean> {
  const created = await createSigningKey('next');
  if (created) await audit('key_created');
  return created;
}

/** Moves keys through next -> active -> retiring -> retired. Safe to run often. */
export async function runKeyMaintenance(now = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    // Only one auth-service instance does this at a time.
    const lock = await tx.execute(
      sql`select pg_try_advisory_xact_lock(${KEY_MAINTENANCE_LOCK_ID}) as locked`,
    );
    if (lock.rows[0]?.locked !== true) return;

    const keys = await tx
      .select()
      .from(signingKeys)
      .where(inArray(signingKeys.status, ['next', 'active', 'retiring']));

    const active = keys.find((key) => key.status === 'active');
    const next = keys.find((key) => key.status === 'next');

    // 1. Very first start: create a key.
    if (!active) {
      await createSigningKey('active', tx);
      return;
    }

    // 2. Time for a scheduled rotation: publish the next key.
    const activeSince = (active.activatedAt ?? active.createdAt).getTime();
    if (!next && now.getTime() - activeSince > config.KEY_ROTATION_DAYS * DAY_MS) {
      await createSigningKey('next', tx);
      logger.info('Scheduled key rotation started');
    }

    // 3. The next key has been public long enough for every service cache: promote it.
    if (next && now.getTime() - next.createdAt.getTime() > config.KEY_NEXT_WAIT_SECONDS * 1000) {
      await tx
        .update(signingKeys)
        .set({ status: 'retiring', retiringAt: now })
        .where(eq(signingKeys.kid, active.kid));

      await tx
        .update(signingKeys)
        .set({ status: 'active', activatedAt: now })
        .where(eq(signingKeys.kid, next.kid));

      logger.info({ kid: next.kid }, 'Signing key promoted to active');
      await audit('key_activated', { meta: { kid: next.kid, previousKid: active.kid } });
    }

    // 4. Every token signed by a retiring key has expired: remove it from JWKS.
    const retireAfterMs = (config.ACCESS_TOKEN_TTL_SECONDS + 120) * 1000;

    for (const key of keys) {
      const isOldEnough =
        key.retiringAt !== null && now.getTime() - key.retiringAt.getTime() > retireAfterMs;

      if (key.status === 'retiring' && isOldEnough) {
        await tx.update(signingKeys).set({ status: 'retired' }).where(eq(signingKeys.kid, key.kid));

        await audit('key_retired', { meta: { kid: key.kid } });
      }
    }
  });

  // Make this instance pick up a newly promoted key right away.
  clearSigningKeyCache();
}

/** Runs key maintenance now and every 30 seconds. */
export function startKeyMaintenance(): NodeJS.Timeout {
  const tick = () =>
    runKeyMaintenance().catch((err) => logger.error({ err }, 'Key maintenance failed'));

  void tick();

  const timer = setInterval(tick, MAINTENANCE_INTERVAL_MS);
  timer.unref();
  return timer;
}
