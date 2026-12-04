import { db } from '../src/db/client.js';
import { users } from '../src/db/schema.js';
import { sentMail } from '../src/lib/mailer.js';
import { hashPassword } from '../src/lib/password.js';

type NewUser = {
  email?: string;
  password?: string;
  verified?: boolean;
  roles?: string[];
};

/** Inserts a user straight into the database (skips the sign-up flow). */
export async function createUser({
  email = 'alice@test.local',
  password = 'correct-horse-battery',
  verified = true,
  roles = ['member'],
}: NewUser = {}) {
  const [user] = await db
    .insert(users)
    .values({
      email,
      passwordHash: await hashPassword(password),
      emailVerifiedAt: verified ? new Date() : null,
      roles,
    })
    .returning();

  return { ...user, password };
}

/** Reads the token from the link in the most recent email. */
export function tokenFromLastMail(): string {
  const mail = sentMail.at(-1);
  const match = mail?.text.match(/token=([\w-]+)/);

  if (!match) throw new Error('No token found in the last email');
  return match[1];
}
