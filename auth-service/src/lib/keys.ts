import { createPrivateKey, generateKeyPairSync, type KeyObject } from 'node:crypto';

import { eq, inArray } from 'drizzle-orm';
import type { JWK } from 'jose';

import { db, type DbOrTx } from '../db/client.js';
import { signingKeys } from '../db/schema.js';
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
