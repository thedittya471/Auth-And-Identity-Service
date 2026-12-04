import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { config } from '../config.js';
import { db } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { audit } from '../lib/audit.js';
import { sendVerificationEmail } from '../lib/emails.js';
import { assertNotLocked, clearLoginFailures, recordLoginFailure } from '../lib/lockout.js';
import { burnPasswordCheck, hashPassword, needsRehash, verifyPassword } from '../lib/password.js';
import { loginLimiter } from '../lib/rate-limit.js';
import {
  clearRefreshCookie,
  REFRESH_COOKIE,
  revokeAllSessions,
  revokeSession,
  rotateRefreshToken,
  setRefreshCookie,
  startSession,
} from '../lib/sessions.js';
import {
  consumeTotpCode,
  createMfaChallenge,
  deleteMfaChallenge,
  readMfaChallenge,
  useRecoveryCode,
} from '../lib/two-factor.js';
import { emailSchema, tokenSchema, totpCodeSchema } from '../lib/validation.js';
import { getAuth, requireAuth, requireTrustedOrigin } from '../middleware/auth.js';

export const authRouter = Router();

const loginBody = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = loginBody.parse(req.body);

  // Locked accounts are refused before the password is even checked.
  await assertNotLocked(email);

  const [user] = await db.select().from(users).where(eq(users.email, email));

  let passwordOk = false;
  if (user) {
    passwordOk = await verifyPassword(user.passwordHash, password);
  } else {
    await burnPasswordCheck(password); // same timing as a real check
  }

  if (!user || !passwordOk) {
    await recordLoginFailure(email, req.ip);
    throw new HttpError(401, 'Invalid email or password');
  }

  await clearLoginFailures(email);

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

  // With 2FA on, the password alone is not enough: ask for a code first.
  if (user.totpEnabled) {
    const mfaToken = await createMfaChallenge(user.id);
    res.json({ mfaRequired: true, mfaToken });
    return;
  }

  res.json(await startSession(user, req, res));
});

const mfaBody = z
  .object({
    mfaToken: tokenSchema,
    code: totpCodeSchema.optional(),
    recoveryCode: z.string().max(20).optional(),
  })
  .refine((body) => body.code || body.recoveryCode, 'Enter a code or a recovery code');

authRouter.post('/login/mfa', loginLimiter, async (req, res) => {
  const { mfaToken, code, recoveryCode } = mfaBody.parse(req.body);

  const userId = await readMfaChallenge(mfaToken);
  if (!userId) throw new HttpError(401, 'Your sign-in expired, please start again');

  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || !user.totpEnabled || !user.totpSecretEnc) {
    throw new HttpError(401, 'Your sign-in expired, please start again');
  }

  const codeOk = code
    ? await consumeTotpCode(user.id, user.totpSecretEnc, code)
    : await useRecoveryCode(user.id, recoveryCode ?? '');

  if (!codeOk) throw new HttpError(401, 'That code is not correct');

  if (recoveryCode) await audit('recovery_code_used', { userId: user.id, ip: req.ip });

  await deleteMfaChallenge(mfaToken);
  res.json(await startSession(user, req, res));
});

authRouter.post('/token/refresh', requireTrustedOrigin, async (req, res) => {
  const refreshToken: unknown = req.cookies?.[REFRESH_COOKIE];
  if (typeof refreshToken !== 'string' || !refreshToken) {
    throw new HttpError(401, 'No refresh token');
  }

  const result = await rotateRefreshToken(refreshToken);

  if (!result.ok) {
    clearRefreshCookie(res);

    if (result.reason === 'reuse') {
      await audit('refresh_reuse_detected', {
        userId: result.userId,
        ip: req.ip,
        meta: { sessionId: result.sessionId },
      });
    }

    throw new HttpError(401, 'Session expired, please sign in again');
  }

  setRefreshCookie(res, result.refreshToken);
  res.json({ accessToken: result.accessToken, expiresIn: config.ACCESS_TOKEN_TTL_SECONDS });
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

authRouter.post('/logout', requireAuth, async (req, res) => {
  const { userId, sessionId } = getAuth(req);

  await revokeSession(sessionId, 'logout', userId);
  await audit('logout', { userId, ip: req.ip });

  clearRefreshCookie(res);
  res.status(204).end();
});

authRouter.post('/logout-all', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);

  await revokeAllSessions(userId, 'logout_all');
  await audit('logout_all', { userId, ip: req.ip });

  clearRefreshCookie(res);
  res.status(204).end();
});
