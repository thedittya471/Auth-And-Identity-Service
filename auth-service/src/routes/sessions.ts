import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { config } from '../config.js';
import { db } from '../db/client.js';
import { sessions } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { audit } from '../lib/audit.js';
import { revokeSession } from '../lib/sessions.js';
import { getAuth, requireAuth } from '../middleware/auth.js';

export const sessionsRouter = Router();

sessionsRouter.get('/sessions', requireAuth, async (req, res) => {
  const { userId, sessionId } = getAuth(req);

  // Sessions unused for longer than the refresh lifetime can no longer be used.
  const cutoff = new Date(Date.now() - config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  const rows = await db
    .select({
      id: sessions.id,
      userAgent: sessions.userAgent,
      ip: sessions.ip,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
    })
    .from(sessions)
    .where(
      and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.lastSeenAt, cutoff)),
    )
    .orderBy(desc(sessions.lastSeenAt));

  res.json({
    sessions: rows.map((session) => ({ ...session, current: session.id === sessionId })),
  });
});

sessionsRouter.delete('/sessions/:id', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);
  const id = z.uuid().parse(req.params.id);

  const revoked = await revokeSession(id, 'signed_out_by_user', userId);
  if (!revoked) throw new HttpError(404, 'Session not found');

  await audit('session_revoked', { userId, ip: req.ip, meta: { sessionId: id } });
  res.status(204).end();
});
