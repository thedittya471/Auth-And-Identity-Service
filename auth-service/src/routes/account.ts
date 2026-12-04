import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { db } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { audit } from '../lib/audit.js';
import {
  sendAlreadyRegisteredEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '../lib/emails.js';
import { unlockAccount } from '../lib/lockout.js';
import { consumeOneTimeToken } from '../lib/one-time-tokens.js';
import { hashPassword } from '../lib/password.js';
import { emailLimiter } from '../lib/rate-limit.js';
import { revokeAllSessions } from '../lib/sessions.js';
import { emailSchema, passwordSchema, tokenSchema } from '../lib/validation.js';
import { logger } from '../logger.js';

export const accountRouter = Router();

const signupBody = z.object({ email: emailSchema, password: passwordSchema });

accountRouter.post('/signup', emailLimiter, async (req, res) => {
  const { email, password } = signupBody.parse(req.body);

  // Hash first, even if the email is taken, so both paths take the same time.
  const passwordHash = await hashPassword(password);

  const [created] = await db
    .insert(users)
    .values({ email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });

  if (created) {
    await audit('signup', { userId: created.id, ip: req.ip });
    await sendVerificationEmail(created.id, email);
  } else {
    await sendAlreadyRegisteredEmail(email);
  }

  // Same answer either way: never reveal which emails have accounts.
  res.status(202).json({ message: 'Check your email to finish signing up.' });
});

const verifyBody = z.object({ token: tokenSchema });

accountRouter.post('/verify-email', async (req, res) => {
  const { token } = verifyBody.parse(req.body);

  const userId = await consumeOneTimeToken(token, 'verify_email');
  if (!userId) throw new HttpError(400, 'This link is invalid or has expired');

  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  await audit('email_verified', { userId, ip: req.ip });

  res.json({ message: 'Email verified. You can sign in now.' });
});

const forgotBody = z.object({ email: emailSchema });

accountRouter.post('/password/forgot', emailLimiter, async (req, res) => {
  const { email } = forgotBody.parse(req.body);

  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));

  if (user) {
    // Not awaited: the response time must not reveal whether the account exists.
    sendPasswordResetEmail(user.id, email)
      .then(() => audit('password_reset_requested', { userId: user.id, ip: req.ip }))
      .catch((err) => logger.error({ err }, 'Failed to send password reset email'));
  }

  res.json({ message: 'If that account exists, we sent a password reset link.' });
});

const resetBody = z.object({ token: tokenSchema, password: passwordSchema });

accountRouter.post('/password/reset', async (req, res) => {
  const { token, password } = resetBody.parse(req.body);

  const passwordHash = await hashPassword(password);

  // Use the link, change the password and sign out everywhere: all or nothing.
  const userId = await db.transaction(async (tx) => {
    const id = await consumeOneTimeToken(token, 'reset_password', tx);
    if (!id) return null;

    await tx.update(users).set({ passwordHash }).where(eq(users.id, id));
    await revokeAllSessions(id, 'password_reset', tx);

    return id;
  });

  if (!userId) throw new HttpError(400, 'This link is invalid or has expired');

  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  await unlockAccount(user.email);

  await audit('password_reset', { userId, ip: req.ip });
  res.json({ message: 'Password updated. Please sign in with your new password.' });
});
