import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { bearer, createUser, loginAs } from './helpers.js';

const app = createApp();
const internalAuth = { Authorization: 'Bearer test-internal-token-test-internal-token' };

describe('roles and revocation feed', () => {
  it('blocks non-admins from the admin API', async () => {
    const member = await createUser();
    const { accessToken } = await loginAs(app, member.email, member.password);

    await request(app).get('/admin/users').set(bearer(accessToken)).expect(403);
  });

  it('removing a role invalidates old tokens and shows up in the revocation feed', async () => {
    const admin = await createUser({ email: 'admin@test.local', roles: ['member', 'admin'] });
    const target = await createUser({ email: 'bob@test.local', roles: ['member', 'admin'] });
    const adminLogin = await loginAs(app, admin.email, admin.password);
    const targetLogin = await loginAs(app, target.email, target.password);
    const since = new Date(Date.now() - 1000).toISOString();

    const res = await request(app)
      .post(`/admin/users/${target.id}/roles`)
      .set(bearer(adminLogin.accessToken))
      .send({ roles: ['member'] })
      .expect(200);

    expect(res.body.user.roles).toEqual(['member']);

    // The target's old token (with admin in it) is now rejected.
    await request(app).get('/me').set(bearer(targetLogin.accessToken)).expect(401);

    const feed = await request(app)
      .get('/internal/revocations')
      .query({ since })
      .set(internalAuth)
      .expect(200);

    expect(feed.body.users).toContainEqual({ userId: target.id, minVersion: 2 });
  });

  it('lists revoked sessions in the feed', async () => {
    const user = await createUser();
    const { accessToken } = await loginAs(app, user.email, user.password);
    const since = new Date(Date.now() - 1000).toISOString();

    await request(app).post('/logout').set(bearer(accessToken)).expect(204);

    const feed = await request(app)
      .get('/internal/revocations')
      .query({ since })
      .set(internalAuth)
      .expect(200);

    expect(feed.body.sessions).toHaveLength(1);
  });

  it('protects the revocation feed with the internal token', async () => {
    await request(app)
      .get('/internal/revocations')
      .query({ since: new Date().toISOString() })
      .expect(401);
  });
});
