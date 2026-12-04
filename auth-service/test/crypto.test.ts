import { describe, expect, it } from 'vitest';

import { decrypt, encrypt, randomToken, safeEqual, sha256 } from '../src/lib/crypto.js';

describe('crypto helpers', () => {
  it('makes unique URL-safe tokens', () => {
    const a = randomToken();
    const b = randomToken();

    expect(a).not.toBe(b);
    expect(a).toMatch(/^[\w-]{43}$/);
  });

  it('hashes the same input to the same SHA-256 value', () => {
    expect(sha256('abc')).toBe(sha256('abc'));
    expect(sha256('abc')).not.toBe(sha256('abd'));
  });

  it('encrypts and decrypts back to the original', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const encrypted = encrypt(secret);

    expect(encrypted).not.toContain(secret);
    expect(decrypt(encrypted)).toBe(secret);
  });

  it('refuses tampered ciphertext', () => {
    const encrypted = Buffer.from(encrypt('hello'), 'base64');
    encrypted[encrypted.length - 1] ^= 1;

    expect(() => decrypt(encrypted.toString('base64'))).toThrow();
  });

  it('compares strings safely', () => {
    expect(safeEqual('same', 'same')).toBe(true);
    expect(safeEqual('same', 'diff')).toBe(false);
    expect(safeEqual('short', 'longer')).toBe(false);
  });
});
