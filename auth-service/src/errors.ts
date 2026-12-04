import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

import { logger } from './logger.js';

/** Throw this from a route to send a specific status and message to the client. */
export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // Bad input caught by zod.
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    }));
    res.status(400).json({ error: 'Invalid request', details });
    return;
  }

  // Errors we threw on purpose.
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  // Errors from Express itself, e.g. invalid JSON body or body too large.
  if (typeof err?.status === 'number' && err.status < 500 && err.expose) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  // Anything else is a bug: log it, but never send details to the client.
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error' });
};
