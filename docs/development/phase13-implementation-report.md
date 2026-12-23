# Phase 13 deployment: implementation and acceptance

## Scope

Deployment of a public, evaluable demo on branch `feat/phase-13-deployment`, cut from `develop` at `2e868d7` (Phase 12 and the Dependabot updates merged). The phase packages the app in container images, hardens the shared demo account for the internet, deploys the stack on the owner's Oracle ARM64 server behind Tailscale Funnel, verifies the public URL and documents how to operate it. The demo runs the **mock AI provider only** (no AI keys exist in the deployment) and the Kokoro voice sidecar. No Prisma schema or migration, provider type, XP amount or badge rule changes.

Decisions: [ADR 0022](../architecture/adr/0022-demo-credentials-rate-limiting-and-production-defaults.md) (credentials, rate limits, probes, production defaults) and [ADR 0024](../architecture/adr/0024-demo-container-deployment.md) (containers and the stack). Amended: [ADR 0013](../architecture/adr/0013-frontend-bff-and-demo-session.md) and [ADR 0016](../architecture/adr/0016-server-avatar-voices.md). Operations guide: [deployment](../deployment.md). ADR 0023 is reserved for the realtime voice study and is intentionally unused here.

## Work packages

| WP  | Name                   | Result                                                                                                                                                                                                                      |
| --- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WP1 | Images                 | `apps/api/Dockerfile` (targets `runtime` and `migrate`), `apps/web/Dockerfile` (Next `output: "standalone"` behind `NEXT_OUTPUT`), `.dockerignore`, web security headers, and a non-required CI job `Docker images`.        |
| WP2 | Credentials and limits | `DEMO_AUTH_MODE=password` with a scrypt hash, per-client throttling, `/health/ready`, Swagger behind `API_DOCS_ENABLED`, trusted-proxy client address, `pnpm demo:reset`, and a production start that refuses an open demo. |
| WP3 | Stack and scripts      | `deploy/demo/`: compose stack (postgres, migrate, api, web, speech), `init-env.sh`, `set-password.sh`, `hash-password.mjs`, `deploy.sh <git-ref>`, `logs.sh`, `down.sh`, `reset-demo.sh`, README.                           |
| WP4 | Public verification    | `apps/web/e2e/demo-public.spec.ts` and `pnpm e2e:demo`: redirect, wrong password, closed API paths, security headers, login burst and, with credentials, the journey to XP and server voice.                                |
| WP5 | Evidence and docs      | Screenshots and walkthrough capture (`pnpm e2e:capture`), `docs/screenshots/`, [deployment](../deployment.md), ADR amendments, README, setup and structure docs, this report.                                               |

## Commits

| Commit    | Summary                                                                     |
| --------- | --------------------------------------------------------------------------- |
| `ced39f1` | build(docker): add api and web images and web security headers (WP1)        |
| `908c8cc` | feat(deploy): add demo compose stack and deploy scripts (WP3)               |
| `3026b2d` | feat(api): harden demo login with credentials, rate limits and probes (WP2) |
| `dbde19d` | feat(api): add demo:reset command for the shared demo adult (WP2)           |
| `9969569` | docs(deploy): document demo credentials, limits and reset (WP2)             |
| `da005a1` | feat(deploy): wire demo auth, probes and rate limits into the stack         |
| `05c8459` | test(e2e): add public verification of the deployed demo (WP4)               |
| `6dfebd7` | fix(deploy): keep the downloaded kokoro models readable                     |
| `3923696` | test(e2e): add screenshot and walkthrough capture for the demo (WP5)        |
| `91941cb` | docs(screenshots): add desktop and mobile captures of the demo (WP5)        |

The documentation commit (this report, the deployment guide and the ADR amendments) closes the phase on the same branch.

## Behavior

| Area           | What changed                                                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Access         | The public login asks for the e-mail and password the owner shares privately. Wrong e-mail, wrong password and missing fields answer the same `401`; five tries a minute per client, then `429`.                               |
| Exposure       | Only the web container publishes a port, on `127.0.0.1:3100`, proxied by Funnel. `/docs` and the API ports are not reachable; every response carries `X-Frame-Options`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`. |
| Containers     | Non-root, all capabilities dropped, read-only root filesystems, CPU and memory limits (about 2.5 CPU and 4 GB), an internal network for postgres, API and sidecar, and the model files as the only host mount (read-only).     |
| Voice          | Kokoro runs in the `speech` container with one concurrent synthesis; a failing sidecar degrades to browser voices and text, and never to a cloud voice.                                                                        |
| Local behavior | Unchanged: `pnpm dev`, `pnpm e2e` and the unit suites keep the passwordless demo (`DEMO_AUTH_MODE=open`).                                                                                                                      |

## Decisions and deviations

- **Restrict access instead of isolating visitors.** The roadmap allowed either; the demo keeps one shared adult behind one password, so visitors with the credentials see the same fictional profiles. `reset-demo.sh` cleans up between evaluations (ADR 0013 amended).
- **Password normalisation.** The password is NFKC-normalised before hashing and verifying, so a password typed with a different Unicode form still matches. `hash-password.mjs` and the verifier share this rule, and `apps/api/test/deploy-hash-password.spec.ts` checks that the script's output is accepted.
- **The `$` in the hash.** `docker-compose` 1.29 and dotenv keep a single-quoted `$` literal, while `$$` would corrupt the value under compose v1. The hash is therefore stored in single quotes and the scripts read `.env` with `sed`, never `source`.
- **Rootless podman quirks.** Healthchecks use `CMD-SHELL` (list form is split on spaces), tmpfs uses `mode=1777` (`uid=` is rejected), the speech image builds on the host network and `deploy.sh` retries the build three times because uv downloads hit bursts of `EAI_AGAIN`. A migrate container that starts before the database network is ready failed once with `P1001`, so `migrate-and-seed.sh` waits up to 60 s for the port.
- **Client address.** Funnel sets `X-Forwarded-For` to the real client address; the BFF forwards it and the API trusts only private-network hops. Verified against the public URL: after a login burst, a request carrying the host's own address was limited and one carrying another address was not, and a forged leading entry did not dodge the limit. The API logs no request addresses, so this was checked by behavior.
- **Self-access.** The server cannot reach its own Funnel name; the public checks pin the public Funnel address (`DEMO_RESOLVE_IP`).
- **Two ADRs, no merge.** ADR 0022 (application behavior) and ADR 0024 (packaging and operation) do not overlap; each links the other. Numbers 0022 and 0024 are stable and 0023 stays free for the realtime voice study.
- **amd64.** Images were built and run on arm64 only; amd64 is exercised by the non-required CI job.
- **Open limits.** In-memory rate limits and sessions mean one API instance, logout does not revoke an issued token (ADR 0013), and a NAT shared by several evaluators shares one login bucket.

## Verification

Integrated branch (`da005a1`), on the shared OCI server with isolated databases:

| Gate                                             | Result                                                                                                                                                                  |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prettier (`format:check`), lint, TypeScript      | Pass                                                                                                                                                                    |
| Unit, HTTP and component tests (`test:coverage`) | 1136 passed (shared 22, AI core 95, web 212, API 807); coverage thresholds pass                                                                                         |
| PostgreSQL tests (`test:db`)                     | 164 passed                                                                                                                                                              |
| Build                                            | Pass                                                                                                                                                                    |
| Browser suite (`pnpm e2e`, 5 projects)           | 121 passed, 4 skipped (run on alternate ports to leave the live demo port free)                                                                                         |
| Images                                           | API runtime, migrate, web and speech built on arm64                                                                                                                     |
| Throwaway stack (password mode)                  | All four services healthy; `/login` 200; wrong passwords `401` then `429`; `/docs` `404`; headers present; `reset-demo.sh` restored the seed                            |
| Public URL, no credentials (`pnpm e2e:demo`)     | 5 passed, 1 skipped (the credentialed journey)                                                                                                                          |
| Credentialed journey (`pnpm e2e:demo`)           | Passed on a throwaway password stack: login, profile, mission, 45 XP and `200 audio/*` from Kokoro. Not run against the public demo: the password stays with the owner. |

## Evidence

Screenshots (desktop 1280×800 and mobile 390×844) are in [`docs/screenshots/`](../screenshots/) and listed in the README. They were captured with `pnpm e2e:capture` against a throwaway password-mode stack on port 3110 with a generated temporary password, never against the public demo. The walkthrough video (login, profile, mission with a correction, server voice, rewards, adult view) is kept out of git.
