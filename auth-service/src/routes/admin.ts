import { asc, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { db } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { audit } from '../lib/audit.js';
import { getAuth, requireAdmin, requireAuth } from '../middleware/auth.js';

export const adminRouter = Router();

adminRouter.get('/admin/users', requireAuth, requireAdmin, async (_req, res) => {
  const rows = await db
    .select({ id: users.id, email: users.email, roles: users.roles, createdAt: users.createdAt })
    .from(users)
    .orderBy(asc(users.createdAt));

  res.json({ users: rows });
});

const rolesBody = z.object({
  roles: z.array(z.enum(['member', 'admin'])).min(1),
});

adminRouter.post('/admin/users/:id/roles', requireAuth, requireAdmin, async (req, res) => {
  const { userId: adminId } = getAuth(req);
  const targetId = z.uuid().parse(req.params.id);
  const roles = [...new Set(rolesBody.parse(req.body).roles)];

  // Bumping authz_version makes every service reject this user's older access tokens.
  const [updated] = await db
    .update(users)
    .set({
      roles,
      authzVersion: sql`${users.authzVersion} + 1`,
      authzChangedAt: new Date(),
    })
    .where(eq(users.id, targetId))
    .returning({ id: users.id, email: users.email, roles: users.roles });

  if (!updated) throw new HttpError(404, 'User not found');

  await audit('roles_changed', { userId: adminId, ip: req.ip, meta: { targetId, roles } });
  res.json({ user: updated });
});
