import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';

import { config } from './config.js';
import { errorHandler } from './errors.js';
import { authRouter } from './routes/auth.js';
import { accountRouter } from './routes/account.js';
import { adminRouter } from './routes/admin.js';
import { internalRouter } from './routes/internal.js';
import { jwksRouter } from './routes/jwks.js';
import { mfaRouter } from './routes/mfa.js';
import { sessionsRouter } from './routes/sessions.js';
import { logger } from './logger.js';
import './types.js';

export function createApp() {
  const app = express();

  // Needed behind a load balancer so req.ip is the real client IP.
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(helmet());
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(accountRouter);
  app.use(authRouter);
  app.use(jwksRouter);
  app.use(sessionsRouter);
  app.use(mfaRouter);
  app.use(adminRouter);
  app.use(internalRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(errorHandler);

  return app;
}
