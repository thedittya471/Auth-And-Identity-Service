import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { bearer, createUser, loginAs } from './helpers.js';

const app = createApp();

describe('sessions', () => {
  it('lists active sessions and marks the current one', async () => {
    const user = await createUser();
    await loginAs(app, user.email, user.password); // laptop
    const phone = await loginAs(app, user.email, user.password);

    const res = await request(app).get('/sessions').set(bearer(phone.accessToken)).expect(200);

    expect(res.body.sessions).toHaveLength(2);
    expect(res.body.sessions.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
  });

  it('signs out one other session', async () => {
    const user = await createUser();
    const laptop = await loginAs(app, user.email, user.password);
    const phone = await loginAs(app, user.email, user.password);

    const list = await request(app).get('/sessions').set(bearer(phone.accessToken));
    const laptopSession = list.body.sessions.find((s: { current: boolean }) => !s.current);

    await request(app)
      .delete(`/sessions/${laptopSession.id}`)
      .set(bearer(phone.accessToken))
      .expect(204);

    await request(app).get('/me').set(bearer(laptop.accessToken)).expect(401);
    await request(app).get('/me').set(bearer(phone.accessToken)).expect(200);
  });

  it('cannot sign out a session of another user', async () => {
    const alice = await createUser({ email: 'alice@test.local' });
    const bob = await createUser({ email: 'bob@test.local' });
    const aliceLogin = await loginAs(app, alice.email, alice.password);
    const bobLogin = await loginAs(app, bob.email, bob.password);

    const list = await request(app).get('/sessions').set(bearer(aliceLogin.accessToken));
    const aliceSessionId = list.body.sessions[0].id;

    await request(app)
      .delete(`/sessions/${aliceSessionId}`)
      .set(bearer(bobLogin.accessToken))
      .expect(404);
  });

  it('logout ends the current session and logout-all ends every session', async () => {
    const user = await createUser();
    const first = await loginAs(app, user.email, user.password);
    const second = await loginAs(app, user.email, user.password);
    const third = await loginAs(app, user.email, user.password);

    await request(app).post('/logout').set(bearer(first.accessToken)).expect(204);
    await request(app).get('/me').set(bearer(first.accessToken)).expect(401);
    await request(app).get('/me').set(bearer(second.accessToken)).expect(200);

    await request(app).post('/logout-all').set(bearer(second.accessToken)).expect(204);
    await request(app).get('/me').set(bearer(second.accessToken)).expect(401);
    await request(app).get('/me').set(bearer(third.accessToken)).expect(401);
  });
});
