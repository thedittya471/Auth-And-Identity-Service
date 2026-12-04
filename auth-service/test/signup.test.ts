import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { sentMail } from '../src/lib/mailer.js';
import { createUser, tokenFromLastMail } from './helpers.js';

const app = createApp();

describe('sign-up and email verification', () => {
  it('creates an account and verifies the email once', async () => {
    await request(app)
      .post('/signup')
      .send({ email: 'New@Test.local', password: 'a-long-password-1' })
      .expect(202);

    expect(sentMail).toHaveLength(1);
    expect(sentMail[0].to).toBe('new@test.local');

    const token = tokenFromLastMail();
    await request(app).post('/verify-email').send({ token }).expect(200);

    // The same link cannot be used twice.
    await request(app).post('/verify-email').send({ token }).expect(400);
  });

  it('does not reveal that an email is already registered', async () => {
    await createUser({ email: 'taken@test.local' });

    const res = await request(app)
      .post('/signup')
      .send({ email: 'taken@test.local', password: 'a-long-password-1' });

    expect(res.status).toBe(202);
    expect(sentMail[0].subject).toMatch(/already have an account/i);
  });

  it('rejects short passwords', async () => {
    const res = await request(app)
      .post('/signup')
      .send({ email: 'bob@test.local', password: 'short' })
      .expect(400);

    expect(res.body.details[0].message).toMatch(/at least 12/);
  });

  it('rejects an unknown verification token', async () => {
    await request(app)
      .post('/verify-email')
      .send({ token: 'x'.repeat(43) })
      .expect(400);
  });
});
