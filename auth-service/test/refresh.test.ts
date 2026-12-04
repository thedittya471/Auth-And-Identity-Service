import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { bearer, createUser, loginAs, readRefreshCookie, WEB_ORIGIN } from './helpers.js';

const app = createApp();

function refresh(refreshToken: string, origin = WEB_ORIGIN) {
  return request(app)
    .post('/token/refresh')
    .set('Origin', origin)
    .set('Cookie', `refresh_token=${refreshToken}`);
}

describe('POST /token/refresh', () => {
  it('rotates the refresh token and returns a new access token', async () => {
    const user = await createUser();
    const { refreshToken } = await loginAs(app, user.email, user.password);

    const res = await refresh(refreshToken).expect(200);

    expect(res.body.accessToken).toBeTypeOf('string');
    expect(readRefreshCookie(res)).not.toBe(refreshToken);
  });

  it('revokes the whole session when an old refresh token is replayed', async () => {
    const user = await createUser();
    const { refreshToken: stolenToken } = await loginAs(app, user.email, user.password);

    // The real user refreshes first.
    const userRefresh = await refresh(stolenToken).expect(200);
    const userNewToken = readRefreshCookie(userRefresh);

    // The attacker replays the stolen (already rotated) token.
    await refresh(stolenToken).expect(401);

    // Now the real user is logged out too: refresh and access token both fail.
    await refresh(userNewToken).expect(401);
    await request(app).get('/me').set(bearer(userRefresh.body.accessToken)).expect(401);
  });

  it('rejects requests from other origins', async () => {
    const user = await createUser();
    const { refreshToken } = await loginAs(app, user.email, user.password);

    await refresh(refreshToken, 'https://evil.example').expect(403);
  });

  it('rejects a missing or unknown token', async () => {
    await request(app).post('/token/refresh').set('Origin', WEB_ORIGIN).expect(401);
    await refresh('x'.repeat(43)).expect(401);
  });
});
