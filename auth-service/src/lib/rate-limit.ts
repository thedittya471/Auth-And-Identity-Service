import { rateLimit } from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';

import { config } from '../config.js';
import { redis } from './redis.js';

function perMinuteLimit(name: string, limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests, please slow down.' },
    // Counters live in Redis, so the limit holds across several auth-service instances.
    store: new RedisStore({
      prefix: `ratelimit:${name}:`,
      sendCommand: (command: string, ...args: string[]) =>
        redis.call(command, ...args) as Promise<RedisReply>,
    }),
  });
}

export const loginLimiter = perMinuteLimit('login', config.IP_LOGIN_LIMIT_PER_MINUTE);

// Endpoints that send emails.
export const emailLimiter = perMinuteLimit('email', 5);
