# ADR 0022 — Demo credentials, rate limiting and production defaults

## Status

Accepted — Phase 13, WP2. Amends [ADR 0013](0013-frontend-bff-and-demo-session.md): the shared demo adult may now sit behind credentials. The container deployment that uses these settings is [ADR 0024](0024-demo-container-deployment.md); this ADR covers only application behavior (credentials, limits, probes, defaults).

## Context

ADR 0013 made the demo login passwordless and shared by every visitor, acceptable for local use and the isolated browser suite. Phase 13 publishes the demo on the internet for one evaluator. The adult area must then require credentials the owner shares privately, abusive traffic must be bounded, and the production defaults must be safe.

## Decision

1. **`DEMO_AUTH_MODE=open|password`, default `open`.** Local development, unit tests and the browser suite keep the passwordless "try demo" flow. In `password` mode `POST /auth/demo` requires `email` (the configured `DEMO_USER_EMAIL`) and `password`. The password is checked against `DEMO_PASSWORD_HASH` with `node:crypto` scrypt, stored as `scrypt$N$r$p$saltBase64$hashBase64` (N=16384, r=8, p=1, 16-byte salt, 64-byte key). Comparison is constant time. A wrong email, a wrong password and missing fields all return the same `401 INVALID_CREDENTIALS`; a wrong email still pays for one scrypt verification, so neither the answer nor its timing names the account. The stored hash is parsed with bounded parameters, so a hostile value cannot exhaust memory.
2. **Startup validation.** `password` mode without a well-formed hash fails startup. With `NODE_ENV=production`, `open` mode fails startup unless `DEMO_AUTH_MODE=open` is explicit **and** `DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION=true`. That override is unsafe: anyone who can reach the site enters the shared adult account.
3. **The mode is a server setting.** The web login page is a dynamic server component that asks `GET /auth/demo/mode` through the BFF's server-side `fetch`. The browser never decides the mode, and if the API cannot be asked the page shows the credential form.
4. **Rate limiting with `@nestjs/throttler`**, one-minute windows per client, in memory (one API instance): 240 requests for every route, 5 for the demo login (wrong passwords count), 30 for conversation turn creation. Limits can be changed with `RATE_LIMIT_GLOBAL_PER_MINUTE`, `RATE_LIMIT_LOGIN_PER_MINUTE` and `RATE_LIMIT_TURNS_PER_MINUTE`. Throttled requests answer `429 {"code":"RATE_LIMITED"}` plus `Retry-After`. Health probes are exempt.
5. **Client identity.** The BFF forwards only the last `X-Forwarded-For` entry, the one the trusted reverse proxy appended, and only if `net.isIP` accepts it; earlier entries are what the visitor sent and are dropped. The server-side helpers (layout identity check, login mode) forward it too. When no valid address exists the BFF sends `0.0.0.0`, a bucket of its own, so that neither unparseable headers nor server-rendered pages ever share the web container's bucket with public traffic (a visitor sending junk entries could otherwise exhaust it and lock every page load out). The API sets Express `trust proxy` to `loopback, uniquelocal`: only private-network hops may vouch for the client, so a public address in the chain is itself the client and forged leading entries are ignored.
6. **`GET /health/ready`** runs `SELECT 1` through Prisma and answers 503 `DATABASE_UNAVAILABLE` on failure, without details. `GET /health` is unchanged.
7. **Swagger UI behind `API_DOCS_ENABLED`**: on outside production, off with `NODE_ENV=production` unless set to `true`.
8. **`pnpm demo:reset`** deletes everything the demo adult owns (profiles, sessions, turns, XP events, badges, vocabulary, safety events, provider configuration) in one transaction and re-runs the idempotent demo seed. It refuses to run unless `DEMO_RESET_CONFIRM=yes` is set on the command line.

## Consequences

The browser suite builds a production-mode API, so `scripts/run-e2e.mjs` sets the explicit open-mode override and raises the limits; no other test needs them. The rate-limit counters reset on restart and are not shared between API instances, which is enough for a single-instance demo. Logout still does not revoke an issued Nest token (ADR 0013). A shared demo account remains a demo: profiles and progress are visible to everyone who holds the credentials, and `demo:reset` is the way to clean up between evaluations.
