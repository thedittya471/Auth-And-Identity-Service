import { and, eq } from 'drizzle-orm';
import type { Request, RequestHandler } from 'express';
import { createLocalJWKSet, jwtVerify, type JWTPayload } from 'jose';

import { config } from '../config.js';
import { db } from '../db/client.js';
import { sessions, users } from '../db/schema.js';
import { HttpError } from '../errors.js';
import { getPublicJwks } from '../lib/keys.js';
import type { AuthContext } from '../types.js';

async function verifyAccessToken(token: string): Promise<JWTPayload> {
  try {
    const jwks = createLocalJWKSet(await getPublicJwks());
    const { payload } = await jwtVerify(token, jwks, {
      issuer: config.ISSUER,
      audience: config.AUDIENCE,
      algorithms: ['EdDSA'],
    });
    return payload;
  } catch {
    throw new HttpError(401, 'Invalid or expired access token');
  }
}

/** Requires a valid access token for a live session. Sets req.auth. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.get('authorization');
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Missing access token');

  const payload = await verifyAccessToken(header.slice('Bearer '.length));
  const userId = String(payload.sub);
  const sessionId = String(payload.sid);

  const [row] = await db
    .select({
      revokedAt: sessions.revokedAt,
      roles: users.roles,
      authzVersion: users.authzVersion,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));

  // Checked inline so TypeScript knows row exists after this line.
  if (!row || row.revokedAt !== null || payload.ver !== row.authzVersion) {
    throw new HttpError(401, 'Session expired, please sign in again');
  }

  req.auth = { userId, sessionId, roles: row.roles };
  next();
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.auth?.roles.includes('admin')) throw new HttpError(403, 'Admins only');
  next();
};

/** Returns req.auth, for routes behind requireAuth. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw new HttpError(401, 'Not signed in');
  return req.auth;
}

/** Only our own web app may use the refresh cookie. */
export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  if (req.get('origin') !== config.WEB_ORIGIN) throw new HttpError(403, 'Untrusted origin');
  next();
};
