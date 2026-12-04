import { randomBytes } from 'node:crypto';

import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { authenticator } from 'otplib';

import { db } from '../db/client.js';
import { recoveryCodes, users } from '../db/schema.js';
import { decrypt, randomToken, sha256 } from './crypto.js';
import { verifyPassword } from './password.js';
import { redis } from './redis.js';

// Accept the previous, current and next 30-second code (clock drift on phones).
authenticator.options = { window: 1 };

const TOTP_STEP_MS = 30_000;
const MFA_CHALLENGE_SECONDS = 5 * 60;
const MFA_MAX_ATTEMPTS = 5;

// ---------- TOTP ----------

export function generateTotpSecret(): string {
  return authenticator.generateSecret();
}

export function totpUri(email: string, secret: string): string {
  return authenticator.keyuri(email, 'Club Auth', secret);
}

/**
 * Checks a code and records its time step in one atomic update.
 * A code from the same or an older step is rejected, so a code works only once.
 */
export async function consumeTotpCode(
  userId: string,
  secretEnc: string,
  code: string,
): Promise<boolean> {
  const delta = authenticator.checkDelta(code, decrypt(secretEnc));
  if (delta === null) return false;

  const step = Math.floor(Date.now() / TOTP_STEP_MS) + delta;

  const updated = await db
    .update(users)
    .set({ totpLastStep: step })
    .where(and(eq(users.id, userId), or(isNull(users.totpLastStep), lt(users.totpLastStep, step))))
    .returning({ id: users.id });

  return updated.length > 0;
}

// ---------- Recovery codes ----------

/** 10 codes like "a1b2c-3d4e5". Shown to the user once. */
export function generateRecoveryCodes(): string[] {
  return Array.from({ length: 10 }, () => {
    const hex = randomBytes(5).toString('hex');
    return `${hex.slice(0, 5)}-${hex.slice(5)}`;
  });
}

/** Uses a recovery code if it matches an unused one. */
export async function useRecoveryCode(userId: string, code: string): Promise<boolean> {
  const normalized = code.trim().toLowerCase();

  const unused = await db
    .select()
    .from(recoveryCodes)
    .where(and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)));

  // At most 10 argon2 checks. Slow on purpose, and recovery logins are rare.
  for (const recoveryCode of unused) {
    if (await verifyPassword(recoveryCode.codeHash, normalized)) {
      const used = await db
        .update(recoveryCodes)
        .set({ usedAt: new Date() })
        .where(and(eq(recoveryCodes.id, recoveryCode.id), isNull(recoveryCodes.usedAt)))
        .returning({ id: recoveryCodes.id });

      return used.length > 0;
    }
  }

  return false;
}

// ---------- Login challenge (between password step and code step) ----------

export async function createMfaChallenge(userId: string): Promise<string> {
  const mfaToken = randomToken();
  await redis.set(`mfa:${sha256(mfaToken)}`, userId, 'EX', MFA_CHALLENGE_SECONDS);
  return mfaToken;
}

/** Returns the user id, or null if expired. After 5 tries the challenge is destroyed. */
export async function readMfaChallenge(mfaToken: string): Promise<string | null> {
  const key = `mfa:${sha256(mfaToken)}`;

  const userId = await redis.get(key);
  if (!userId) return null;

  const attempts = await redis.incr(`${key}:attempts`);
  if (attempts === 1) await redis.expire(`${key}:attempts`, MFA_CHALLENGE_SECONDS);

  if (attempts > MFA_MAX_ATTEMPTS) {
    await redis.del(key);
    return null;
  }

  return userId;
}

export async function deleteMfaChallenge(mfaToken: string): Promise<void> {
  await redis.del(`mfa:${sha256(mfaToken)}`);
}
