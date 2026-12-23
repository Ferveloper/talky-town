# ADR 0024 — Container deployment of the public demo

## Status

Accepted — Phase 13, WP1 and WP3. Builds on [ADR 0022](0022-demo-credentials-rate-limiting-and-production-defaults.md), which owns the application behavior (credentials, rate limits, probes, production defaults); this ADR owns only packaging, the stack and its operation. Resolves the demo boundary left open in [ADR 0013](0013-frontend-bff-and-demo-session.md) and places the Kokoro sidecar of [ADR 0016](0016-server-avatar-voices.md) on the VPS. Decision 1 is amended by [ADR 0025](0025-node-24-vitest-5-nestjs-12-prisma-7.md): the images use Node.js 24, and the Prisma client no longer has a native engine.

## Context

Phase 13 publishes a demo for the evaluator on the owner's Oracle ARM64 server, shared with other projects, through Tailscale Funnel. The stack must run without paid AI keys (mock provider only), be reproducible from a git ref, and expose as little as possible.

## Decision

1. **Images.** `apps/api/Dockerfile` (targets `runtime` and `migrate`) and `apps/web/Dockerfile` build from the monorepo root on `node:20-bookworm-slim`, install with `pnpm install --frozen-lockfile`, build with Turborepo and run as the non-root `node` user. The API ships a `pnpm deploy --prod` copy with the Prisma client generated in the image for the build architecture (OpenSSL 3, so both `linux-arm64` and `linux-amd64` work without extra `binaryTargets`). The `migrate` target keeps the Prisma CLI and `tsx`; it runs `prisma migrate deploy` and the idempotent seed as a one-shot job. The web image uses Next `output: "standalone"`, enabled by `NEXT_OUTPUT=standalone` so local `next start` and the browser suite stay unchanged. CI builds both for amd64 in a non-required job.
2. **Compose stack in `deploy/demo/`** (compatible with docker-compose 1.29 on podman): `postgres`, `migrate`, `api`, `web` and the Kokoro `speech` sidecar. Only `web` publishes a port, on `127.0.0.1:3100`; the funnel proxies it. Postgres, the API and the sidecar sit on an internal network with no route out. Every service drops all capabilities, forbids privilege escalation, uses a read-only root filesystem (tmpfs where needed), has CPU and memory limits (about 2.5 CPU and 4 GB in total) and restarts unless stopped. No container socket is mounted; the only host mount is the read-only Kokoro model directory.
3. **Secrets** live in `deploy/demo/.env` (mode 600, never committed). `init-env.sh` generates them with `openssl rand`; `set-password.sh` stores only the scrypt hash, in single quotes so the `$` separators survive docker-compose and dotenv.
4. **Web security headers** (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` with `microphone=(self)`) apply to every route.
5. **`deploy.sh <git-ref>`** works from a dedicated clone, checks out the ref, verifies the Kokoro models by checksum, builds, starts the stack, waits for health (`/health/ready` for the API) and runs a smoke test against the login page. It is idempotent; `reset-demo.sh` wipes the demo adult's data between evaluations.

## Consequences

The demo is as reproducible as its git ref, and a leaked container has no network route out and no host access beyond the model files. Rate-limit counters and sessions live in one API instance, which matches the single-host demo. The speech sidecar is optional: if it is unhealthy, deploys still succeed and avatars fall back to browser voices.
