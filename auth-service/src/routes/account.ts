import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { db } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { audit } from '../lib/audit.js';
import { sendAlreadyRegisteredEmail, sendVerificationEmail } from '../lib/emails.js';
import { consumeOneTimeToken } from '../lib/one-time-tokens.js';
import { hashPassword } from '../lib/password.js';
import { emailSchema, passwordSchema, tokenSchema } from '../lib/validation.js';

export const accountRouter = Router();

const signupBody = z.object({ email: emailSchema, password: passwordSchema });

accountRouter.post('/signup', async (req, res) => {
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
