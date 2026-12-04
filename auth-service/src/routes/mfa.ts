import { eq } from 'drizzle-orm';
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';

import { db } from '../db/client.js';
import { recoveryCodes, users } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { audit } from '../lib/audit.js';
import { encrypt } from '../lib/crypto.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import {
  consumeTotpCode,
  generateRecoveryCodes,
  generateTotpSecret,
  totpUri,
} from '../lib/two-factor.js';
import { totpCodeSchema } from '../lib/validation.js';
import { getAuth, requireAuth } from '../middleware/auth.js';

export const mfaRouter = Router();

async function loadUser(userId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) throw new HttpError(401, 'Not signed in');
  return user;
}

mfaRouter.post('/mfa/setup', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);
  const user = await loadUser(userId);

  if (user.totpEnabled) throw new HttpError(409, 'Two-factor authentication is already on');

  // Saved but not active until the user proves it works in /mfa/enable.
  const secret = generateTotpSecret();
  await db
    .update(users)
    .set({ totpSecretEnc: encrypt(secret) })
    .where(eq(users.id, userId));

  const otpauthUrl = totpUri(user.email, secret);
  res.json({ secret, otpauthUrl, qrCode: await QRCode.toDataURL(otpauthUrl) });
});

const enableBody = z.object({ code: totpCodeSchema });

mfaRouter.post('/mfa/enable', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);
  const { code } = enableBody.parse(req.body);
  const user = await loadUser(userId);

  if (user.totpEnabled) throw new HttpError(409, 'Two-factor authentication is already on');
  if (!user.totpSecretEnc) throw new HttpError(400, 'Start the setup first');

  const codeOk = await consumeTotpCode(userId, user.totpSecretEnc, code);
  if (!codeOk) throw new HttpError(400, 'That code is not correct, try the next one');

  const codes = generateRecoveryCodes();
  const codeHashes = await Promise.all(codes.map((recoveryCode) => hashPassword(recoveryCode)));

  await db.transaction(async (tx) => {
    await tx.update(users).set({ totpEnabled: true }).where(eq(users.id, userId));
    await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
    await tx.insert(recoveryCodes).values(codeHashes.map((codeHash) => ({ userId, codeHash })));
  });

  await audit('mfa_enabled', { userId, ip: req.ip });

  // The only time the plain codes are ever shown.
  res.json({ recoveryCodes: codes });
});

const disableBody = z.object({ password: z.string().min(1).max(128), code: totpCodeSchema });

mfaRouter.post('/mfa/disable', requireAuth, async (req, res) => {
  const { userId } = getAuth(req);
  const { password, code } = disableBody.parse(req.body);
  const user = await loadUser(userId);

  if (!user.totpEnabled || !user.totpSecretEnc) {
    throw new HttpError(400, 'Two-factor authentication is not on');
  }

  const passwordOk = await verifyPassword(user.passwordHash, password);
  const codeOk = passwordOk && (await consumeTotpCode(userId, user.totpSecretEnc, code));
  if (!codeOk) throw new HttpError(401, 'Wrong password or code');

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ totpEnabled: false, totpSecretEnc: null, totpLastStep: null })
      .where(eq(users.id, userId));
    await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  });

  await audit('mfa_disabled', { userId, ip: req.ip });
  res.status(204).end();
});
