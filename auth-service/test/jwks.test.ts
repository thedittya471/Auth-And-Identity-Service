import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { getActiveSigningKey } from '../src/lib/keys.js';

const app = createApp();

describe('GET /.well-known/jwks.json', () => {
  it('publishes the active public key and never the private key', async () => {
    const active = await getActiveSigningKey();

    const res = await request(app).get('/.well-known/jwks.json').expect(200);
    const key = res.body.keys.find((k: { kid: string }) => k.kid === active.kid);

    expect(key).toMatchObject({ kty: 'OKP', crv: 'Ed25519', alg: 'EdDSA', use: 'sig' });
    expect(key.d).toBeUndefined(); // "d" would be the private part
    expect(res.headers['cache-control']).toContain('max-age=');
  });
});
