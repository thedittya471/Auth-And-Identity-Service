import { SignJWT } from 'jose';

import { config } from '../config.js';
import { getActiveSigningKey } from './keys.js';

export type TokenUser = {
  id: string;
  roles: string[];
  authzVersion: number;
};

/**
 * Short-lived JWT. Claims:
 *  sub = user id, sid = session id, roles, ver = authz version (bumped on role change).
 */
export async function signAccessToken(user: TokenUser, sessionId: string): Promise<string> {
  const { kid, privateKey } = await getActiveSigningKey();

  return new SignJWT({ sid: sessionId, roles: user.roles, ver: user.authzVersion })
    .setProtectedHeader({ alg: 'EdDSA', kid, typ: 'JWT' })
    .setSubject(user.id)
    .setIssuer(config.ISSUER)
    .setAudience(config.AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${config.ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(privateKey);
}
