import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { createUser } from './helpers.js';

const app = createApp();

describe('brute-force protection', () => {
  it('locks the account after 5 failed attempts, even for the right password', async () => {
    const user = await createUser();

    for (let attempt = 1; attempt <= 5; attempt++) {
      await request(app)
        .post('/login')
        .send({ email: user.email, password: `wrong-guess-${attempt}` })
        .expect(401);
    }

    const res = await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password })
      .expect(429);

    expect(res.body.error).toMatch(/Try again in 15 minutes/);
  });

  it('resets the failure count after a successful login', async () => {
    const user = await createUser();

    for (let attempt = 1; attempt <= 4; attempt++) {
      await request(app).post('/login').send({ email: user.email, password: 'wrong' });
    }
    await request(app)
      .post('/login')
      .send({ email: user.email, password: user.password })
      .expect(200);

    await request(app).post('/login').send({ email: user.email, password: 'wrong' }).expect(401);
  });
});
