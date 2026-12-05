# ADR 0001: JWT access tokens, opaque refresh tokens

## Status

Accepted

## Context

Services must verify 2,000 requests per second without calling the auth service, and
revocation must still reach every service within 1 minute.

## Decision

- Access tokens are JWTs signed with EdDSA (Ed25519). Claims: `sub`, `sid`, `roles`, `ver`,
  `iss`, `aud`, `exp`; header `kid`. Services verify them locally with keys from JWKS.
- Refresh tokens are opaque 256-bit random strings, checked only by the auth service. The server
  stores only their SHA-256 hash.
- Revocation: services poll `GET /internal/revocations` every 15 s and keep an in-memory set of
  revoked session ids and per-user minimum token versions (`ver`).

## Consequences

- Verification is local and fast. Measured end to end through demo-events on one development
  machine: 1,995 requests per second, p95 255 µs per request, 0% failures
  (`docs/demo-results.md`).
- Revocation is not instant in services, but bounded at about 15 s. Measured in the demo: access
  to demo-admin was lost after 9.0 s.
- A new service only needs `verify-lib` and the internal token.
