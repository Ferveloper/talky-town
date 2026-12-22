# TalkyTown public demo (deploy/demo)

Docker Compose stack for the Phase 13 demo: mock AI only, password-protected shared demo account,
published on `127.0.0.1:3100` for Tailscale Funnel. Design notes: [ADR 0024](../../docs/architecture/adr/0024-demo-container-deployment.md).

## First deployment

```bash
cd ~/repos/talkytown-demo/deploy/demo
./init-env.sh https://<public-origin>   # random secrets, .env with mode 600
./set-password.sh                       # prompts twice, stores only the scrypt hash
./deploy.sh <git-ref>                   # build, migrate, start, wait for health, smoke test
```

`deploy.sh` creates the clone `~/repos/talkytown-demo` on first use (override with
`TALKYTOWN_DEMO_DIR`; source repository with `TALKYTOWN_SRC`). Run it again for a new ref or to
repair the stack; it is idempotent.

## Operations

| Command               | Effect                                                                 |
| --------------------- | ---------------------------------------------------------------------- |
| `./logs.sh [service]` | Follow logs                                                            |
| `./down.sh`           | Stop and remove containers and network, keep the database              |
| `./down.sh --purge`   | Also delete the database volume                                        |
| `./reset-demo.sh`     | Wipe the demo adult's profiles and progress, re-seed (asks to confirm) |
| `./set-password.sh`   | Change the password; run `./deploy.sh <git-ref>` to apply it           |

Set `COMPOSE_PROJECT_NAME` and `WEB_PORT` in `.env` to run a second, throwaway copy (for example
`talkytown-test` on port 3110). Never commit `.env` or the downloaded `models/`.

## Public verification

`pnpm e2e:demo` runs `apps/web/e2e/demo-public.spec.ts` against a deployed demo; it starts no local
stack and is skipped without `DEMO_BASE_URL`. Without credentials it checks the login redirect, the
friendly wrong-password error, the closed API paths, the security headers and the login rate limit
(the burst locks the login bucket for about a minute). With `DEMO_EMAIL` and `DEMO_PASSWORD` it also
runs login → profile → mission → XP → server voice, and leaves one "Prueba E2E" profile that
`./reset-demo.sh` removes. Run it from the demo host itself with `DEMO_RESOLVE_IP=<public Funnel
address>`, because the host cannot reach its own Funnel name.

```bash
read -rsp 'Demo password: ' DEMO_PASSWORD && export DEMO_PASSWORD && echo
DEMO_BASE_URL=https://vnic-devenger.taild97742.ts.net DEMO_EMAIL=<demo email> pnpm e2e:demo
unset DEMO_PASSWORD
```
