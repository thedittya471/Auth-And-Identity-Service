import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { sentMail } from '../src/lib/mailer.js';
import { bearer, createUser, loginAs, tokenFromLastMail } from './helpers.js';

const app = createApp();

describe('password reset', () => {
  it('resets the password with a single-use link and signs out every session', async () => {
    const user = await createUser();
    const oldLogin = await loginAs(app, user.email, user.password);

    await request(app).post('/password/forgot').send({ email: user.email }).expect(200);

    // The email is sent in the background.
    await vi.waitFor(() => expect(sentMail).toHaveLength(1));
    const token = tokenFromLastMail();

    await request(app)
      .post('/password/reset')
      .send({ token, password: 'my-brand-new-password' })
      .expect(200);

    // Old session is gone, new password works, old password does not.
    await request(app).get('/me').set(bearer(oldLogin.accessToken)).expect(401);
    await loginAs(app, user.email, 'my-brand-new-password');
    await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password })
      .expect(401);

    // The link cannot be used again.
    await request(app)
      .post('/password/reset')
      .send({ token, password: 'another-new-password' })
      .expect(400);
  });

  it('answers the same for unknown emails and sends nothing', async () => {
    const res = await request(app)
      .post('/password/forgot')
      .send({ email: 'nobody@test.local' })
      .expect(200);

    expect(res.body.message).toMatch(/If that account exists/);
    expect(sentMail).toHaveLength(0);
  });

  it('rejects an expired link', async () => {
    const user = await createUser();
    await request(app).post('/password/forgot').send({ email: user.email });
    await vi.waitFor(() => expect(sentMail).toHaveLength(1));
    const token = tokenFromLastMail();

    vi.useFakeTimers({ toFake: ['Date'] });

    try {
      vi.setSystemTime(Date.now() + 31 * 60 * 1000); // 31 minutes later

      await request(app)
        .post('/password/reset')
        .send({ token, password: 'my-brand-new-password' })
        .expect(400);
    } finally {
      vi.useRealTimers();
    }
  });
});
