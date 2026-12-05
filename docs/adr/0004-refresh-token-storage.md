# ADR 0004: refresh token in an HttpOnly cookie, SHA-256 hash on the server

## Status

Accepted

## Context

A stolen refresh token gives long-lived access, so it must be hard to steal from the browser
and useless if the database leaks.

## Decision

- Client: `HttpOnly; SameSite=Strict` cookie with `Path=/token/refresh`, and `Secure` in
  production. The access token is held in memory only, never in localStorage.
- The refresh endpoint also checks the `Origin` header against `WEB_ORIGIN`.
- Server: only `SHA-256(token)` is stored. A fast hash is enough because the token has 256 bits
  of randomness, and it allows an indexed lookup.
- Rotation on every use; reuse of a rotated token revokes the whole session.
- Browser tabs take turns refreshing (Web Locks API) to avoid false reuse detection.

## Consequences

- XSS cannot read the refresh token; CSRF cannot use it.
- A database leak does not reveal usable refresh tokens.
- `Secure` is off outside production, so the cookie also works over plain `http://localhost`
  during development.
- The auth service and web app must be on the same site (e.g. auth.club.org and
  app.club.org) for SameSite=Strict cookies to work. Ports do not count as a different site.
