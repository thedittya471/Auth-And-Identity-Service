import type { RequestHandler } from 'express';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

import { RevocationList, type RevocationFeed } from './revocation-list.js';
import type { AuthContext } from './types.js';

export type AuthOptions = {
  authUrl: string; // where to reach the auth service, e.g. http://localhost:4000
  issuer: string; // expected "iss" claim
  audience: string; // expected "aud" claim
  internalToken: string; // secret for the revocation feed
  jwksCacheSeconds?: number; // default 300
  pollSeconds?: number; // default 15
};

const STALE_AFTER_MS = 45_000; // 3 missed polls
const FEED_OVERLAP_MS = 60_000; // re-ask a bit of the past so nothing slips through
const PRUNE_AFTER_MS = 10 * 60_000;

export function createAuth(options: AuthOptions) {
  // Fetches public keys once, caches them, and re-fetches when it sees an unknown "kid"
  // (that happens right after a key rotation).
  const jwks = createRemoteJWKSet(new URL('/.well-known/jwks.json', options.authUrl), {
    cacheMaxAge: (options.jwksCacheSeconds ?? 300) * 1000,
    cooldownDuration: 30_000,
  });

  const revocations = new RevocationList();
  let since = new Date(Date.now() - PRUNE_AFTER_MS);
  let timer: NodeJS.Timeout | undefined;

  async function pollRevocations(): Promise<void> {
    try {
      const url = new URL('/internal/revocations', options.authUrl);
      url.searchParams.set('since', since.toISOString());

      const response = await fetch(url, {
        headers: { authorization: `Bearer ${options.internalToken}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`revocation feed returned ${response.status}`);

      const feed = (await response.json()) as RevocationFeed;
      revocations.apply(feed);
      revocations.prune(PRUNE_AFTER_MS);

      since = new Date(new Date(feed.now).getTime() - FEED_OVERLAP_MS);
    } catch (error) {
      console.error('[verify-lib] revocation poll failed:', error);
    }
  }

  async function verify(token: string): Promise<JWTPayload | null> {
    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer: options.issuer,
        audience: options.audience,
        algorithms: ['EdDSA'],
      });
      return payload;
    } catch {
      return null;
    }
  }

  /** Requires a valid, non-revoked access token. Sets req.auth. */
  const requireAuth: RequestHandler = async (req, res, next) => {
    const header = req.get('authorization');
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing access token' });
      return;
    }

    const payload = await verify(header.slice('Bearer '.length));
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired access token' });
      return;
    }

    const auth: AuthContext = {
      userId: String(payload.sub),
      sessionId: String(payload.sid),
      roles: Array.isArray(payload.roles) ? payload.roles.map(String) : [],
    };

    if (revocations.isRevoked(auth.sessionId, auth.userId, Number(payload.ver))) {
      res.status(401).json({ error: 'Session revoked, please sign in again' });
      return;
    }

    req.auth = auth;
    next();
  };

  /** Use after requireAuth. Admin access fails closed if revocation data is stale. */
  function requireRole(role: string): RequestHandler {
    return (req, res, next) => {
      if (role === 'admin' && revocations.isStale(STALE_AFTER_MS)) {
        res.status(503).json({ error: 'Authorization data is stale, try again shortly' });
        return;
      }

      if (!req.auth?.roles.includes(role)) {
        res.status(403).json({ error: `Requires role: ${role}` });
        return;
      }

      next();
    };
  }

  async function start(): Promise<void> {
    await pollRevocations();
    timer = setInterval(pollRevocations, (options.pollSeconds ?? 15) * 1000);
    timer.unref();
  }

  function stop(): void {
    clearInterval(timer);
  }

  return { requireAuth, requireRole, start, stop };
}
