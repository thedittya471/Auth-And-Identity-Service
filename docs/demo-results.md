# Demo results

Measured locally on 2026-12-05 with the auth-service at production hashing cost
(`ARGON2_MEMORY_KIB=65536`, `ARGON2_TIME_COST=3`). Commands are in `tasks/todo.md`, commit 30.

| Brief requirement                                | Result                                                                                                                                                                       |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 300 logins per minute                            | 601 logins at 5/s for 2 min. 0.00% failed. p95 169 ms (limit 1000 ms).                                                                                                       |
| 2,000 local verifications per second             | 120,002 requests for 1 min. 0.00% failed. Measured rate about 1,995/s. Median 223 µs, p95 255 µs.                                                                            |
| Key rotation under traffic, zero failed requests | 24,050 requests over 2 min, 0.00% failed. Rotation started about 25 s in; the log shows `Signing key promoted to active` and JWKS holds the retiring and the new active key. |
| Replayed refresh token revokes the session       | PASS. The reused token returns 401, and the user's new token also returns 401.                                                                                               |
| Brute-force lockout after 5 failures             | Attempts 1-5 return 401. Attempts 6-8 return 429.                                                                                                                            |
| Removed admin loses access within 1 minute       | PASS. Access to demo-admin was lost after 9.0 s.                                                                                                                             |

Notes:

- The rotation test used shortened timings set as inline environment variables
  (`JWKS_CACHE_SECONDS=10`, `KEY_NEXT_WAIT_SECONDS=20`). `.env` was not changed.
- `npm run keys:rotate` prints the wait from `.env` (600 s), not from the running service.
  The message is wrong whenever the running service uses different timings.
