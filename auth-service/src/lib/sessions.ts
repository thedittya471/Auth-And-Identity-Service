import { and, eq, isNull } from 'drizzle-orm';
import type { Request, Response } from 'express';

import { config, isProduction } from '../config.js';
import { db, type DbOrTx } from '../db/client.js';
import { refreshTokens, sessions, users } from '../db/schema.js';
import { audit } from './audit.js';
import { randomToken, sha256 } from './crypto.js';
import { signAccessToken, type TokenUser } from './tokens.js';

export const REFRESH_COOKIE = 'refresh_token';

// The browser sends the cookie only to this path, never to other endpoints.
const REFRESH_COOKIE_PATH = '/token/refresh';

const DAY_MS = 24 * 60 * 60 * 1000;

function refreshCookieOptions() {
  return {
    httpOnly: true, // JavaScript cannot read it, so XSS cannot steal it
    secure: isProduction, // HTTPS only in production
    sameSite: 'strict' as const, // never sent by other sites
    path: REFRESH_COOKIE_PATH,
  };
}

export function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...refreshCookieOptions(),
    maxAge: config.REFRESH_TOKEN_TTL_DAYS * DAY_MS,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
}

/** Creates a refresh token and stores only its hash. */
export async function createRefreshToken(
  sessionId: string,
  parentId: string | null,
  client: DbOrTx = db,
): Promise<string> {
  const refreshToken = randomToken();

  await client.insert(refreshTokens).values({
    sessionId,
    parentId,
    tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * DAY_MS),
  });

  return refreshToken;
}

/** Signs a user in on this device: new session, refresh cookie and access token. */
export async function startSession(user: TokenUser, req: Request, res: Response) {
  const [session] = await db
    .insert(sessions)
    .values({
      userId: user.id,
      userAgent: req.get('user-agent')?.slice(0, 255),
      ip: req.ip,
    })
    .returning({ id: sessions.id });

  const refreshToken = await createRefreshToken(session.id, null);
  const accessToken = await signAccessToken(user, session.id);

  await audit('login_success', { userId: user.id, ip: req.ip });

  setRefreshCookie(res, refreshToken);
  return { accessToken, expiresIn: config.ACCESS_TOKEN_TTL_SECONDS };
}

type RotateResult =
  | { ok: true; refreshToken: string; accessToken: string }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'reuse'; userId: string; sessionId: string };

/**
 * Swaps a refresh token for a new one. Runs in one transaction with a row lock, so two
 * requests with the same token cannot both succeed: the second one is treated as reuse.
 */
export async function rotateRefreshToken(refreshToken: string): Promise<RotateResult> {
  return db.transaction(async (tx): Promise<RotateResult> => {
    const [row] = await tx
      .select({ token: refreshTokens, session: sessions })
      .from(refreshTokens)
      .innerJoin(sessions, eq(sessions.id, refreshTokens.sessionId))
      .where(eq(refreshTokens.tokenHash, sha256(refreshToken)))
      .for('update');

    const isInvalid = !row || row.session.revokedAt !== null || row.token.expiresAt < new Date();
    if (isInvalid) return { ok: false, reason: 'invalid' };

    // Already rotated before = stolen. Kill the whole session for everyone.
    if (row.token.usedAt) {
      await tx
        .update(sessions)
        .set({ revokedAt: new Date(), revokeReason: 'refresh_token_reuse' })
        .where(eq(sessions.id, row.session.id));

      return { ok: false, reason: 'reuse', userId: row.session.userId, sessionId: row.session.id };
    }

    await tx
      .update(refreshTokens)
      .set({ usedAt: new Date() })
      .where(eq(refreshTokens.id, row.token.id));

    await tx
      .update(sessions)
      .set({ lastSeenAt: new Date() })
      .where(eq(sessions.id, row.session.id));

    // Load fresh roles, so a role change applies at the next refresh.
    const [user] = await tx
      .select({ id: users.id, roles: users.roles, authzVersion: users.authzVersion })
      .from(users)
      .where(eq(users.id, row.session.userId));

    const nextRefreshToken = await createRefreshToken(row.session.id, row.token.id, tx);
    const accessToken = await signAccessToken(user, row.session.id);

    return { ok: true, refreshToken: nextRefreshToken, accessToken };
  });
}

/** Revokes one session of this user. Returns false if it does not exist or is already revoked. */
export async function revokeSession(
  sessionId: string,
  reason: string,
  userId: string,
): Promise<boolean> {
  const revoked = await db
    .update(sessions)
    .set({ revokedAt: new Date(), revokeReason: reason })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .returning({ id: sessions.id });

  return revoked.length > 0;
}

/** Revokes every live session of a user (sign out everywhere). */
export async function revokeAllSessions(
  userId: string,
  reason: string,
  client: DbOrTx = db,
): Promise<void> {
  await client
    .update(sessions)
    .set({ revokedAt: new Date(), revokeReason: reason })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}
