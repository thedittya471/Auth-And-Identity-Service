import { gt } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { config } from '../config.js';
import { db } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { safeEqual } from '../lib/crypto.js';

export const internalRouter = Router();

const revocationsQuery = z.object({ since: z.coerce.date() });

/**
 * What changed since a point in time:
 *  sessions = ids of sessions revoked (logout, reuse detected, password reset...)
 *  users    = users whose roles changed, with the minimum token version still valid
 */
internalRouter.get('/internal/revocations', async (req, res) => {
  const header = req.get('authorization') ?? '';
  if (!safeEqual(header, `Bearer ${config.INTERNAL_API_TOKEN}`)) {
    throw new HttpError(401, 'Unauthorized');
  }

  const { since } = revocationsQuery.parse(req.query);
  const now = new Date();

  const revokedSessions = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(gt(sessions.revokedAt, since));

  const changedUsers = await db
    .select({ userId: users.id, minVersion: users.authzVersion })
    .from(users)
    .where(gt(users.authzChangedAt, since));

  res.json({
    now: now.toISOString(),
    sessions: revokedSessions.map((session) => session.id),
    users: changedUsers,
  });
});
