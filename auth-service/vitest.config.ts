import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

import { defineConfig } from 'vitest/config';

const testEnv = parseEnv(readFileSync('.env.test', 'utf8')) as Record<string, string>;

// global-setup.ts runs in this process, so it needs the env too.
Object.assign(process.env, testEnv);

export default defineConfig({
  test: {
    env: testEnv,
    globalSetup: './test/global-setup.ts',
    setupFiles: ['./test/setup.ts'],
    fileParallelism: false, // all test files share one database
    testTimeout: 20_000,
  },
});
