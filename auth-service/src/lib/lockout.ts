import { HttpError } from '../errors.js';
import { audit } from './audit.js';
import { redis } from './redis.js';

const MAX_FAILURES = 5;
const FAILURE_WINDOW_SECONDS = 15 * 60;
const BASE_LOCK_SECONDS = 15 * 60;
const MAX_LOCK_SECONDS = 24 * 60 * 60;

const failKey = (email: string) => `login:fail:${email}`;
const lockKey = (email: string) => `login:lock:${email}`;
const lockCountKey = (email: string) => `login:lockcount:${email}`;

/** Throws 429 while the account is locked. */
export async function assertNotLocked(email: string): Promise<void> {
  const secondsLeft = await redis.ttl(lockKey(email));

  if (secondsLeft > 0) {
    const minutes = Math.ceil(secondsLeft / 60);
    throw new HttpError(429, `Too many failed attempts. Try again in ${minutes} minutes.`);
  }
}

/** Counts a wrong password. The 5th failure locks the account. */
export async function recordLoginFailure(email: string, ip?: string): Promise<void> {
  const failures = await redis.incr(failKey(email));
  if (failures === 1) await redis.expire(failKey(email), FAILURE_WINDOW_SECONDS);

  await audit('login_failed', { ip, meta: { email } });

  if (failures < MAX_FAILURES) return;

  // Each lock in the same day lasts twice as long as the previous one.
  const lockCount = await redis.incr(lockCountKey(email));
  await redis.expire(lockCountKey(email), MAX_LOCK_SECONDS);

  const lockSeconds = Math.min(BASE_LOCK_SECONDS * 2 ** (lockCount - 1), MAX_LOCK_SECONDS);
  await redis.set(lockKey(email), '1', 'EX', lockSeconds);
  await redis.del(failKey(email));

  await audit('account_locked', { ip, meta: { email, lockSeconds } });
}

export async function clearLoginFailures(email: string): Promise<void> {
  await redis.del(failKey(email));
}

/** After a password reset the owner has proven control, so remove every lock. */
export async function unlockAccount(email: string): Promise<void> {
  await redis.del(failKey(email), lockKey(email), lockCountKey(email));
}
