import { createAuth } from '@club/verify-lib';
import express from 'express';
import helmet from 'helmet';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const auth = createAuth({
  authUrl: requiredEnv('AUTH_URL'),
  issuer: requiredEnv('ISSUER'),
  audience: requiredEnv('AUDIENCE'),
  internalToken: requiredEnv('INTERNAL_API_TOKEN'),
  jwksCacheSeconds: Number(process.env.JWKS_CACHE_SECONDS ?? 300),
});

const startedAt = Date.now();

const app = express();
app.use(helmet());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/admin/stats', auth.requireAuth, auth.requireRole('admin'), (req, res) => {
  res.json({
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    requestedBy: req.auth?.userId,
  });
});

await auth.start();

const port = Number(process.env.DEMO_ADMIN_PORT ?? 4002);
app.listen(port, () => {
  console.log(`demo-admin listening on http://localhost:${port}`);
});
