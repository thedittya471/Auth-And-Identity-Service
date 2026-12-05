# ADR 0003: argon2id at about 150-250 ms per hash on production hardware

## Status

Accepted

## Context

Slow hashing protects leaked hashes but costs login latency and CPU. We must handle 300 logins
per minute (5 per second) at production cost.

## Decision

argon2id with m = 64 MiB, t = 3, p = 1. The cost is set in `.env` (`ARGON2_MEMORY_KIB`,
`ARGON2_TIME_COST`), and `npm run measure-hash` shows the time per hash on a given machine.
Parameters are stored in each hash; old hashes are upgraded on the next login.

## Consequences

- Measured on the development machine (10 cores) with these settings: 68 ms per hash, single
  run. The target of 150-250 ms applies to production hardware, so tune `ARGON2_TIME_COST` or
  `ARGON2_MEMORY_KIB` there.
- Under load (300 logins per minute through the login endpoint): p95 169 ms, 0% failures
  (`docs/demo-results.md`).
- Memory budget: 64 MiB per concurrent hash.
- Unknown emails run a dummy hash so timing does not reveal accounts.
- Lockout and per-IP limits stop attackers from using hashing as a CPU-exhaustion attack.
