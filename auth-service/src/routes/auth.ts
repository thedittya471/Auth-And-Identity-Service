import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { db } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { sendVerificationEmail } from '../lib/emails.js';
import { burnPasswordCheck, hashPassword, needsRehash, verifyPassword } from '../lib/password.js';
import { startSession } from '../lib/sessions.js';
import { emailSchema } from '../lib/validation.js';
import { getAuth, requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

const loginBody = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = loginBody.parse(req.body);

  const [user] = await db.select().from(users).where(eq(users.email, email));

  let passwordOk = false;
  if (user) {
    passwordOk = await verifyPassword(user.passwordHash, password);
  } else {
    await burnPasswordCheck(password); // same timing as a real check
  }

  if (!user || !passwordOk) {
    throw new HttpError(401, 'Invalid email or password');
  }

  // Checked only after the password, so this does not reveal which emails exist.
  if (!user.emailVerifiedAt) {
    await sendVerificationEmail(user.id, user.email);
    throw new HttpError(403, 'Please verify your email first. We sent you a new link.');
  }

  // Upgrade old hashes when the cost settings change.
  if (needsRehash(user.passwordHash)) {
    const passwordHash = await hashPassword(password);
    await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));
  }

  res.json(await startSession(user, req, res));
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      roles: users.roles,
      totpEnabled: users.totpEnabled,
    })
    .from(users)
    .where(eq(users.id, userId));

  res.json(user);
});
