import argon2 from 'argon2';

import { config } from '../config.js';

const hashOptions = {
  type: argon2.argon2id,
  memoryCost: config.ARGON2_MEMORY_KIB,
  timeCost: config.ARGON2_TIME_COST,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, hashOptions);
}

export function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password);
}

/** True when the hash was made with older cost settings and should be upgraded. */
export function needsRehash(hash: string): boolean {
  return argon2.needsRehash(hash, hashOptions);
}

let dummyHash: string | undefined;

/**
 * Spends the same time as a real password check. Used when the email does not exist,
 * so attackers cannot tell real accounts apart by response time.
 */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= await hashPassword('dummy-password-for-timing');
  await argon2.verify(dummyHash, password);
}
