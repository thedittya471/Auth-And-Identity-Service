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

type ClubEvent = { id: number; title: string; date: string };

// Demo data only, kept in memory.
const events: ClubEvent[] = [{ id: 1, title: 'Welcome meetup', date: '2027-01-15' }];

const app = express();
app.use(helmet());
app.use(express.json({ limit: '10kb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Any signed-in member can read events.
app.get('/events', auth.requireAuth, auth.requireRole('member'), (_req, res) => {
  res.json({ events });
});

// Only admins can create events.
app.post('/events', auth.requireAuth, auth.requireRole('admin'), (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
  if (!title) {
    res.status(400).json({ error: 'title is required' });
    return;
  }

  const event = { id: events.length + 1, title, date: new Date().toISOString().slice(0, 10) };
  events.push(event);

  res.status(201).json({ event });
});

await auth.start();

const port = Number(process.env.DEMO_EVENTS_PORT ?? 4001);
app.listen(port, () => {
  console.log(`demo-events listening on http://localhost:${port}`);
});
