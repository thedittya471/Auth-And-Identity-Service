import { sql } from 'drizzle-orm';
import { afterAll, beforeEach } from 'vitest';

import { db, pool } from '../src/db/client.js';
import { sentMail } from '../src/lib/mailer.js';
import { redis } from '../src/lib/redis.js';

beforeEach(async () => {
  // signing_keys is kept on purpose: the key cache in memory must match the database.
  await db.execute(sql`
    TRUNCATE users, one_time_tokens, sessions, refresh_tokens, recovery_codes, audit_log
    RESTART IDENTITY CASCADE
  `);
  await redis.flushdb();
  sentMail.length = 0;
});

afterAll(async () => {
  await pool.end();
  await redis.quit();
});
