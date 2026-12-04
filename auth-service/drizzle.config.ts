import { defineConfig } from 'drizzle-kit';

// Only "generate" runs from this file, and it never connects to the database,
// so no connection string is needed here.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
