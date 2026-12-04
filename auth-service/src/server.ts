import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db/client.js';
import { startKeyMaintenance } from './lib/keys.js';
import { redis } from './lib/redis.js';
import { logger } from './logger.js';

const app = createApp();
const keyMaintenance = startKeyMaintenance();

const server = app.listen(config.PORT, () => {
  logger.info(`auth-service listening on http://localhost:${config.PORT}`);
});

function shutdown() {
  logger.info('Shutting down');
  clearInterval(keyMaintenance);

  server.close(async () => {
    await pool.end();
    await redis.quit();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
