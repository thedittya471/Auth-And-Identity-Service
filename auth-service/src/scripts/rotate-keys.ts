import { config } from '../config.js';
import { pool } from '../db/client.js';
import { requestKeyRotation } from '../lib/keys.js';

const created = await requestKeyRotation();

if (created) {
  console.log(
    `New "next" key published. The running auth-service makes it active in about ` +
      `${config.KEY_NEXT_WAIT_SECONDS} seconds.`,
  );
} else {
  console.log('A rotation is already in progress.');
}

await pool.end();
