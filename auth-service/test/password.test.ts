import { describe, expect, it } from 'vitest';

import { hashPassword, verifyPassword } from '../src/lib/password.js';

describe('password hashing', () => {
  it('uses argon2id with a random salt', async () => {
    const first = await hashPassword('my-secret-password');
    const second = await hashPassword('my-secret-password');

    expect(first).toMatch(/^\$argon2id\$/);
    expect(first).not.toBe(second);
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const hash = await hashPassword('my-secret-password');

    expect(await verifyPassword(hash, 'my-secret-password')).toBe(true);
    expect(await verifyPassword(hash, 'wrong-password')).toBe(false);
  });
});
