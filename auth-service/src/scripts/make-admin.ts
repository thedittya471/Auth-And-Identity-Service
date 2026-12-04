import { eq, sql } from 'drizzle-orm';

import { db, pool } from '../db/client.js';
import { users } from '../db/schema.js';

const email = process.argv[2]?.trim().toLowerCase();

if (!email) {
  console.error('Usage: npm run make-admin -w auth-service -- <email>');
  process.exit(1);
}

const [user] = await db
  .update(users)
  .set({
    roles: ['member', 'admin'],
    authzVersion: sql`${users.authzVersion} + 1`,
    authzChangedAt: new Date(),
  })
  .where(eq(users.email, email))
  .returning({ id: users.id });

console.log(user ? `${email} is now an admin.` : `No user with email ${email}.`);
await pool.end();
