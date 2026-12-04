import type { Request, Response } from 'express';

import { config, isProduction } from '../config.js';
import { db, type DbOrTx } from '../db/client.js';
import { refreshTokens, sessions } from '../db/schema.js';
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
