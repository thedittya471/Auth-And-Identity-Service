# ADR 0002: 5-minute access tokens plus a 15-second revocation feed

## Status

Accepted

## Context

A removed admin must lose access in every service within 1 minute. Very short tokens (60 s)
would meet this without extra machinery but cause constant refreshes and more false
"token reuse" alarms when several tabs refresh at once.

## Decision

Access tokens live 5 minutes. Services poll the revocation feed every 15 s. If the feed has not
answered for 45 s, services refuse admin routes (fail closed). Other routes keep working on the
last known revocation data.

## Consequences

- Worst case revocation is about 15 s plus the time to notice the change. Measured in the demo:
  9.0 s.
- Refresh traffic is 5x lower than with 60 s tokens.
- Admin routes depend on the feed. An auth-service outage disables admin actions after 45 s,
  by design.
