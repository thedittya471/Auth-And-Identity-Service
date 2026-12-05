# Club Auth and Identity Service

A central login service the club's apps can trust: email sign-up, argon2id passwords, short-lived
JWT access tokens, rotating refresh tokens with theft detection, session management, TOTP 2FA,
role-based access control, account lockout, and zero-downtime signing-key rotation via JWKS.

## Architecture

```
web (React) ──► auth-service (Express, Postgres, Redis) ──► JWKS + revocation feed
                                                                │
                     demo-events, demo-admin (verify-lib) ◄─────┘
```

- `auth-service/` — identity provider
- `verify-lib/` — middleware services use to verify tokens and roles locally
- `demo-events/`, `demo-admin/` — two services enforcing RBAC
- `web/` — frontend
- `scripts/` — load tests and attack demos
- `docs/adr/` — design decisions

## Quick start

Requirements: Node 22+, Docker.

```bash
npm install
cp .env.example .env          # then fill ENCRYPTION_KEY and INTERNAL_API_TOKEN (see comments)
npm run infra:up              # Postgres, Redis, Mailpit
npm run db:migrate
npm run dev                   # auth :4000, events :4001, admin :4002, web :5173
```

Open http://localhost:5173 and create an account. Emails arrive at http://localhost:8025.

Make yourself admin:

```bash
npm run make-admin -w auth-service -- you@example.com
```

## Commands

| Command                               | Description                                  |
| ------------------------------------- | -------------------------------------------- |
| `npm run dev`                         | Run everything in watch mode                 |
| `npm run check`                       | Format check, lint, typecheck, tests         |
| `npm run build`                       | Build all packages                           |
| `npm run db:generate`                 | Create a migration after editing `schema.ts` |
| `npm run db:migrate`                  | Apply migrations                             |
| `npm run keys:rotate -w auth-service` | Start a signing-key rotation                 |
| `npm run app:up`                      | Run the backend in Docker                    |

## API

| Method       | Path                                        | Auth           |
| ------------ | ------------------------------------------- | -------------- |
| POST         | `/signup`, `/verify-email`                  | –              |
| POST         | `/login`, `/login/mfa`                      | –              |
| POST         | `/token/refresh`                            | refresh cookie |
| POST         | `/logout`, `/logout-all`                    | access token   |
| GET / DELETE | `/sessions`, `/sessions/:id`                | access token   |
| POST         | `/password/forgot`, `/password/reset`       | –              |
| POST         | `/mfa/setup`, `/mfa/enable`, `/mfa/disable` | access token   |
| GET          | `/me`                                       | access token   |
| GET / POST   | `/admin/users`, `/admin/users/:id/roles`    | admin          |
| GET          | `/.well-known/jwks.json`                    | –              |
| GET          | `/internal/revocations?since=`              | internal token |

## Demos

See `tasks/todo.md` commit 30 and `docs/demo-results.md`.

## Production checklist

- [ ] HTTPS everywhere; auth and web on the same site (e.g. `auth.club.org`, `app.club.org`)
- [ ] `NODE_ENV=production` (enables `Secure` cookies, JSON logs)
- [ ] Fresh `ENCRYPTION_KEY` and `INTERNAL_API_TOKEN` from a secret manager, never in git
- [ ] `ISSUER`, `WEB_ORIGIN`, `AUTH_URL` set to the real URLs
- [ ] `TRUST_PROXY=1` (or the number of proxies) behind a load balancer
- [ ] Real SMTP credentials (`SMTP_HOST`, `SMTP_PORT=465/587`, `SMTP_USER`, `SMTP_PASS`)
- [ ] Argon2 cost tuned with `npm run measure-hash -w auth-service` on the real server
- [ ] `UV_THREADPOOL_SIZE` set to the CPU core count in the environment (the app does not set it)
- [ ] Run `node dist/db/migrate.js` before starting a new version
- [ ] Postgres backups enabled; Redis persistence not required (only counters and challenges)
- [ ] Alerts on `refresh_reuse_detected` and `account_locked` audit events
