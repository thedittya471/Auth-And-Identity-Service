import type { Express } from 'express';
import { authenticator } from 'otplib';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { bearer, createUser, loginAs } from './helpers.js';

const app = createApp();

async function enableMfa(server: Express, accessToken: string) {
  const setup = await request(server).post('/mfa/setup').set(bearer(accessToken)).expect(200);
  const secret: string = setup.body.secret;

  const enable = await request(server)
    .post('/mfa/enable')
    .set(bearer(accessToken))
    .send({ code: authenticator.generate(secret) })
    .expect(200);

  return { secret, recoveryCodes: enable.body.recoveryCodes as string[] };
}

/** Freezes the clock 5 seconds into a 30-second TOTP window, so tests are not flaky. */
function freezeClock() {
  const startOfStep = Math.floor(Date.now() / 30_000) * 30_000;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(startOfStep + 5_000);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('two-factor authentication', () => {
  it('asks for a code after the password and rejects a reused code', async () => {
    freezeClock();
    const user = await createUser();
    const { accessToken } = await loginAs(app, user.email, user.password);
    const { secret } = await enableMfa(app, accessToken);

    const login = await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password })
      .expect(200);

    expect(login.body.mfaRequired).toBe(true);
    expect(login.body.accessToken).toBeUndefined();

    // The code that was just used to enable 2FA cannot be used again.
    await request(app)
      .post('/login/mfa')
      .send({ mfaToken: login.body.mfaToken, code: authenticator.generate(secret) })
      .expect(401);

    // 30 seconds later there is a fresh code, which works.
    vi.setSystemTime(Date.now() + 30_000);
    const res = await request(app)
      .post('/login/mfa')
      .send({ mfaToken: login.body.mfaToken, code: authenticator.generate(secret) })
      .expect(200);

    expect(res.body.accessToken).toBeTypeOf('string');
  });

  it('accepts each recovery code only once', async () => {
    const user = await createUser();
    const { accessToken } = await loginAs(app, user.email, user.password);
    const { recoveryCodes } = await enableMfa(app, accessToken);

    expect(recoveryCodes).toHaveLength(10);

    const first = await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password });
    await request(app)
      .post('/login/mfa')
      .send({ mfaToken: first.body.mfaToken, recoveryCode: recoveryCodes[0] })
      .expect(200);

    const second = await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password });
    await request(app)
      .post('/login/mfa')
      .send({ mfaToken: second.body.mfaToken, recoveryCode: recoveryCodes[0] })
      .expect(401);
  });

  it('destroys the login challenge after 5 wrong codes', async () => {
    const user = await createUser();
    const { accessToken } = await loginAs(app, user.email, user.password);
    const { secret } = await enableMfa(app, accessToken);

    const login = await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password });

    for (let i = 0; i < 5; i++) {
      await request(app)
        .post('/login/mfa')
        .send({ mfaToken: login.body.mfaToken, code: '000000' })
        .expect(401);
    }

    // Even the right code no longer works with this challenge.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 30_000);
    const res = await request(app)
      .post('/login/mfa')
      .send({ mfaToken: login.body.mfaToken, code: authenticator.generate(secret) })
      .expect(401);

    expect(res.body.error).toMatch(/expired/);
  });

  it('turns 2FA off with password and code', async () => {
    freezeClock();
    const user = await createUser();
    const { accessToken } = await loginAs(app, user.email, user.password);
    const { secret } = await enableMfa(app, accessToken);

    vi.setSystemTime(Date.now() + 30_000);
    await request(app)
      .post('/mfa/disable')
      .set(bearer(accessToken))
      .send({ password: user.password, code: authenticator.generate(secret) })
      .expect(204);

    const me = await request(app).get('/me').set(bearer(accessToken)).expect(200);
    expect(me.body.totpEnabled).toBe(false);
  });
});
