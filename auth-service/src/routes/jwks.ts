import { Router } from 'express';

import { config } from '../config.js';
import { getPublicJwks } from '../lib/keys.js';

export const jwksRouter = Router();

jwksRouter.get('/.well-known/jwks.json', async (_req, res) => {
  const jwks = await getPublicJwks();

  res.set('Cache-Control', `public, max-age=${config.JWKS_CACHE_SECONDS}`);
  res.json(jwks);
});
