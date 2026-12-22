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
