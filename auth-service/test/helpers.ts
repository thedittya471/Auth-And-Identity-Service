import type { Express } from 'express';
import request from 'supertest';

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

export const WEB_ORIGIN = 'http://localhost:5173';

/** Pulls the refresh token value out of a Set-Cookie header. */
export function readRefreshCookie(res: request.Response): string {
  const cookies = (res.headers['set-cookie'] ?? []) as unknown as string[];
  const cookie = cookies.find((c) => c.startsWith('refresh_token='));

  return cookie?.split(';')[0].split('=')[1] ?? '';
}

export async function loginAs(app: Express, email: string, password: string) {
  const res = await request(app).post('/login').send({ email, password }).expect(200);

  return {
    accessToken: res.body.accessToken as string,
    refreshToken: readRefreshCookie(res),
  };
}

export function bearer(accessToken: string) {
  return { Authorization: `Bearer ${accessToken}` };
}
