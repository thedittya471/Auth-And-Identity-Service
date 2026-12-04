import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { sentMail } from '../src/lib/mailer.js';
import { bearer, createUser } from './helpers.js';

const app = createApp();

describe('POST /login', () => {
  it('returns an access token and a secure refresh cookie', async () => {
    const user = await createUser();

    const res = await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password })
      .expect(200);

    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.body.expiresIn).toBe(300);

    const cookie = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/^refresh_token=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/token\/refresh/);

    const me = await request(app).get('/me').set(bearer(res.body.accessToken)).expect(200);
    expect(me.body).toMatchObject({ email: user.email, roles: ['member'], totpEnabled: false });
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const user = await createUser();

    const wrongPassword = await request(app)
      .post('/login')
      .send({ email: user.email, password: 'wrong-password' })
      .expect(401);

    const unknownEmail = await request(app)
      .post('/login')
      .send({ email: 'nobody@test.local', password: 'wrong-password' })
      .expect(401);

    expect(wrongPassword.body.error).toBe('Invalid email or password');
    expect(unknownEmail.body.error).toBe('Invalid email or password');
  });

  it('blocks unverified accounts and sends a new verification link', async () => {
    const user = await createUser({ verified: false });

    await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password })
      .expect(403);

    expect(sentMail.at(-1)?.subject).toBe('Verify your email');
  });

  it('rejects requests without a valid access token', async () => {
    await request(app).get('/me').expect(401);
    await request(app).get('/me').set(bearer('not-a-jwt')).expect(401);
  });
});
