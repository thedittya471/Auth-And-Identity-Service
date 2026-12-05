import { db, pool } from '../db/client.js';
import { users } from '../db/schema.js';
import { hashPassword } from '../lib/password.js';

const count = Number(process.argv[2] ?? 50);
const passwordHash = await hashPassword('load-test-password-123');

const rows = Array.from({ length: count }, (_, i) => ({
  email: `load${i}@test.local`,
  passwordHash,
  emailVerifiedAt: new Date(),
}));

await db.insert(users).values(rows).onConflictDoNothing();

console.log(`Seeded ${count} load-test users (password: load-test-password-123).`);
await pool.end();
