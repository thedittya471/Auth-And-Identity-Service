import { describe, expect, it } from 'vitest';

import { config } from '../src/config.js';
import { db } from '../src/db/client.js';
import { signingKeys } from '../src/db/schema.js';
import {
  clearSigningKeyCache,
  getActiveSigningKey,
  getPublicJwks,
  requestKeyRotation,
  runKeyMaintenance,
} from '../src/lib/keys.js';

async function publishedKids() {
  const jwks = await getPublicJwks();
  return jwks.keys.map((key) => key.kid);
}

describe('signing key rotation', () => {
  it('publishes, promotes and finally retires keys in the safe order', async () => {
    await db.delete(signingKeys);
    clearSigningKeyCache();

    const first = await getActiveSigningKey();

    // Step 1: the next key is published but not used for signing yet.
    expect(await requestKeyRotation()).toBe(true);
    expect(await requestKeyRotation()).toBe(false); // only one rotation at a time
    expect(await publishedKids()).toHaveLength(2);

    await runKeyMaintenance();
    expect((await getActiveSigningKey()).kid).toBe(first.kid);

    // Step 2: after the wait, the next key becomes active. The old one stays published.
    const afterWait = new Date(Date.now() + (config.KEY_NEXT_WAIT_SECONDS + 1) * 1000);
    await runKeyMaintenance(afterWait);

    const second = await getActiveSigningKey();
    expect(second.kid).not.toBe(first.kid);
    expect(await publishedKids()).toContain(first.kid);

    // Step 3: once its tokens have expired, the old key disappears from JWKS.
    const afterRetire = new Date(
      afterWait.getTime() + (config.ACCESS_TOKEN_TTL_SECONDS + 121) * 1000,
    );
    await runKeyMaintenance(afterRetire);

    expect(await publishedKids()).toEqual([second.kid]);
  });
});
