import { and, eq, gt, isNull } from 'drizzle-orm';

import { db, type DbOrTx } from '../db/client.js';
import { oneTimeTokens } from '../db/schema.js';
import { randomToken, sha256 } from './crypto.js';

export type OneTimePurpose = 'verify_email' | 'reset_password';

export async function createOneTimeToken(
  userId: string,
  purpose: OneTimePurpose,
  ttlMinutes: number,
): Promise<string> {
  const token = randomToken();

  await db.insert(oneTimeTokens).values({
    userId,
    purpose,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
  });

  return token;
}

/** Marks the token used and returns its user id, or null if invalid, expired or used. */
export async function consumeOneTimeToken(
  token: string,
  purpose: OneTimePurpose,
  client: DbOrTx = db,
): Promise<string | null> {
  const [row] = await client
    .update(oneTimeTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(oneTimeTokens.tokenHash, sha256(token)),
        eq(oneTimeTokens.purpose, purpose),
        isNull(oneTimeTokens.usedAt),
        gt(oneTimeTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: oneTimeTokens.userId });

  return row?.userId ?? null;
}
