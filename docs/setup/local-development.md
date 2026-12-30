# Local Development

## Prerequisites

- Node.js 22.12+ (CI and the container images use Node.js 24)
- pnpm 9+
- Docker and Docker Compose
- Git

## Steps

```bash
pnpm install
cp .env.example .env
# Set JWT_SECRET to a private value of at least 32 characters before runtime startup.
docker compose up -d --wait postgres
pnpm db:migrate
pnpm db:seed
pnpm db:verify
pnpm dev
```

The Prisma scripts load `.env` first, then fill missing values from `.env.example`.
dotenv-cli keeps the first value, so local configuration takes precedence.
The example defaults match the included Docker Compose PostgreSQL service.

Runtime requires explicit JWT_SECRET; application never generates one. Generate a
private value locally using Node crypto.randomBytes(32).toString('hex'), then save
it in ignored .env. Tests inject their own deterministic secret. Never commit or
share runtime secrets. Database-selected Mock provider requires no paid AI keys;
AI_PROVIDER environment variable no longer selects or overrides adult settings.

Use [Phase 4 Swagger walkthrough](phase4-demo-walkthrough.md) for the functional
backend, or the [Phase 8 browser walkthrough](phase8-frontend-walkthrough.md) for the
functional frontend. Successful UI data always comes from NestJS.

Compose binds PostgreSQL to `127.0.0.1:15432`, forwarding to container port 5432.
This avoids the native Windows PostgreSQL service on 5432. Until Phase 14 the port was
55432, which Windows can reserve for Hyper-V or WSL at any restart: Docker then answers
`bind: An attempt was made to access a socket in a way forbidden by its access permissions`.
An older `.env` with 55432 keeps working while that port is free. To use another port, set
`POSTGRES_PORT` in `.env` and use the same host port in `DATABASE_URL`. Existing
Phase 2 `.env` files must update the URL when switching to the Compose service.
Do not change or stop the unrelated Windows PostgreSQL service.
`--wait` waits for the PostgreSQL healthcheck before migrations. Without it, a
newly started container may still be initializing and Prisma can report P1001;
wait for it to become healthy and retry, without resetting data.
The healthcheck uses container TCP explicitly, avoiding the temporary Unix socket
used during first-time PostgreSQL initialization.

## Database Development

`pnpm db:migrate` deploys the committed migration history. After intentionally
editing the schema, use `pnpm db:migrate:dev --name <short-name>` to create and
apply a new migration with a shadow database. Then run `pnpm run postinstall`, because
Prisma 7 no longer regenerates the client after a migration. The CLI reads its paths and
URL from `apps/api/prisma.config.ts`. Never rewrite an applied migration.
Review SQL before sharing it; custom CHECK constraints live in migration SQL.
No reset is needed for the Phase 2 to Phase 3 upgrade.

The Phase 3 migration converts mission age ranges before dropping `ageBand` and
intentionally removes the raw safety `inputSnippet` column. Back up meaningful
data first. Invalid custom mission ranges cause an atomic migration failure and
must be corrected in the old schema before retrying through Prisma's documented
failed-migration recovery process.

To check repeatable demo data and PostgreSQL constraints:

```bash
pnpm db:validate
pnpm db:seed
pnpm db:verify
pnpm db:seed
pnpm db:verify
```

`pnpm test:db` resets the demo adult, so it deletes the profiles of the database in
`DATABASE_URL`, which is the development one by default. Give it a database of its own. The
variables of the shell win over `.env`:

```bash
docker compose exec -T postgres createdb -U talkytown talkytown_test
export DATABASE_URL='postgresql://talkytown:talkytown@localhost:15432/talkytown_test?schema=public'
pnpm db:migrate
pnpm db:seed
pnpm test:db
unset DATABASE_URL
```

Verification reports counts and a fingerprint, not child messages. Both hashes
must match without concurrent writes. IDs and historical timestamps remain stable;
catalog/profile `updatedAt` may change. Existing non-demo records are not removed.
The seed updates named demo profiles/catalog rows, so use a local demo database.
The default unit suite (`pnpm test`) needs neither PostgreSQL nor API keys.

To measure coverage, run `pnpm test:coverage`. It runs the same suite with
`@vitest/coverage-v8` and fails if a package is under its threshold. Reports are written
to `coverage/` in each package; open `coverage/index.html` for the HTML view. `pnpm test:db`
and the Python sidecar have no coverage. See the
[testing strategy](../development/testing-strategy.md).

Phase 7 also supports `pnpm gamification:catalog` without demo seeding. Run
`pnpm gamification:reconcile` to preview historical awards/cache repairs and add
`--apply` to persist them, optionally with `--child-profile-id ID`. Catalog sync
and repeated reconciliation preserve existing awards. Seed-owned historical award
timestamps are checked exactly; runtime awards are preserved and counted separately.
Current streak caches are rebuilt from all ledger practice using Madrid dates;
the fingerprint excludes this time-dependent value. See
[Phase 7 Mock walkthrough and administration](phase7-gamification-walkthrough.md).

PostgreSQL must be reachable via `DATABASE_URL`. On Windows, start Docker Desktop
before running Compose. A sandbox may lack access to Docker's named pipe or Prisma's
native migration engine; run the same commands in your normal terminal when denied.

## Real AI providers — Phase 5

Mock requires no keys. Configure real URL/model through adult API endpoints, keys
only in AI_CLOUD_API_KEY/AI_LOCAL_API_KEY. Authorize trusted cloud origins or
additional local hosts/ports/CIDRs in config/ai-runtime-policy.json and restart API.
Default policy permits local loopback at 11434/1234, no cloud destination.
POST /ai-providers/:providerType/test verifies inference/schema, not just connectivity.
PUT /ai-providers/active does not establish credential validity. Existing sessions
retain provider/model; close active sessions before changing that provider URL.
See [real-runtime setup and required manual evidence](phase5-real-provider-walkthrough.md).

The seed preserves existing active selection. Tests explicitly inject test secrets
and blank real-provider credentials. CI uses local fake HTTP plus PostgreSQL.

## URLs

## Phase 8 BFF and browser configuration

The web dev/start scripts load root .env and then .env.example. Production start
explicitly sets NODE_ENV=production. TALKYTOWN_API_URL points to Nest from Next's
server; WEB_APP_ORIGIN is the exact browser origin, including its port. The legacy
NEXT_PUBLIC_API_URL is not used for browser API calls. Do not expose API keys.

BFF_READ_TIMEOUT_MS defaults to 10000; BFF_OPERATION_TIMEOUT_MS defaults to 150000.
The existing local provider can spend up to 120 seconds across attempts. Your
hosting runtime/proxy must allow the chosen timeout; Next configuration cannot
extend a platform's hard request limit. A shorter timeout leaves an ambiguous
write and the client must preserve its UUID/body. Cookies are Secure on HTTPS
WEB_APP_ORIGIN, host-only, HttpOnly, SameSite=Lax and last at most two hours.

See [isolated browser setup](phase8-frontend-walkthrough.md). E2E_DATABASE_URL must
name a separate existing local database ending in \_e2e. Do not point it at the
developer database. Fixtures are qualified by the run's unique adult email.

### Development addresses

- Web: http://localhost:3000
- API: http://localhost:3001
- API docs: http://localhost:3001/docs
- Health: http://localhost:3001/health (liveness) and http://localhost:3001/health/ready (database)

## Optional server avatar voices

See [Phase 9 enhanced voices](phase9-enhanced-voices.md): set `SPEECH_SERVICE_URL`/`SPEECH_SERVICE_TOKEN`, run `pnpm speech:models` once and `pnpm speech:dev` beside `pnpm dev`. Sidecar tests: `pnpm speech:test`.

## Browser voice setup

No speech packages, models or keys are required. Use localhost or HTTPS and an available supported desktop Chrome. Local-only recognition requires a real on-device API and an already-installed English/Spanish pack; unsupported/policy-blocked/missing-pack states keep typing available. To demonstrate recognition when local is unavailable, use **Adultos**, read the vendor-processing notice and explicitly select browser-service mode. Return using in-app links; reload resets this choice. Browser microphone permissions and vendor/network availability still determine whether recognition works. No automatic pack installation or remote fallback.

Install local OS English/Spanish voices only through normal adult-managed OS setup if desired; the app never downloads voices. Missing local voices keep replies readable. Follow [Phase 9 walkthrough](phase9-voice-walkthrough.md); record real microphone/audio results separately from mocked CI. All automated acceptance uses isolated databases and Mock/fake HTTP AI, never real speech APIs or ML models.

## Demo login, rate limits and reset

`DEMO_AUTH_MODE=open` (the default) keeps the passwordless "Entrar en la demo" button. For a shared
deployment use `DEMO_AUTH_MODE=password` and set `DEMO_PASSWORD_HASH` (format
`scrypt$N$r$p$saltBase64$hashBase64`); the login screen then asks for `DEMO_USER_EMAIL` and the
password. With `NODE_ENV=production` an open demo refuses to start unless
`DEMO_AUTH_MODE=open` and the unsafe `DEMO_AUTH_ALLOW_OPEN_IN_PRODUCTION=true` are both set.
See [ADR 0022](../architecture/adr/0022-demo-credentials-rate-limiting-and-production-defaults.md).

Requests are limited per client (240/min overall, 5/min for the demo login, 30/min for
conversation turns); `RATE_LIMIT_*_PER_MINUTE` changes them. Swagger (`/docs`) is off in
production unless `API_DOCS_ENABLED=true`.

To clean a shared demo between evaluations:

```bash
DEMO_RESET_CONFIRM=yes pnpm demo:reset
```

## Run with Docker

The public demo stack (`deploy/demo/`) also runs on a developer machine: PostgreSQL, migrations and seed, API, web and the Kokoro sidecar in containers, with the mock provider and a password-protected login. It needs `docker` (or rootless `podman`) with `docker-compose` 1.29+, `git`, `curl`, `openssl`, Node.js and `uv` or `python3`.

```bash
cd deploy/demo
./init-env.sh http://127.0.0.1:3100   # secrets and .env (mode 600); the origin must match the browser URL
./set-password.sh                     # hidden prompt, stores only the hash
TALKYTOWN_DEMO_DIR="$(git rev-parse --show-toplevel)" ./deploy.sh develop   # build, start, health checks, smoke test
```

`TALKYTOWN_DEMO_DIR` makes the script use this clone. Without it, `deploy.sh` creates a second clone in `~/repos/talkytown-demo`, which has no `.env` yet, and stops. The script checks out the latest `develop` of `origin` without a branch and refuses to run with uncommitted tracked changes; `git switch develop` returns to your branch.

Open `http://127.0.0.1:3100` and sign in with `DEMO_USER_EMAIL` (default `demo@talkytown.local`) and the password you set. `pnpm e2e` uses ports 3200 to 3202, so it never clashes with this stack. To run a second copy, set `WEB_PORT` and `COMPOSE_PROJECT_NAME` in `deploy/demo/.env` and make `WEB_APP_ORIGIN` match. Operation, redeploys, rollback and troubleshooting: [deployment guide](../deployment.md).

Two Playwright runs sit beside `pnpm e2e` and are not part of it:

- `pnpm e2e:demo`: checks a deployed demo from outside (`DEMO_BASE_URL`, optional `DEMO_EMAIL` and `DEMO_PASSWORD`), see the [deploy README](../../deploy/demo/README.md#public-verification).
- `pnpm e2e:capture`: saves the README screenshots to `docs/screenshots/` and records the demo video from a freshly started throwaway stack (`CAPTURE_EMAIL`, `CAPTURE_PASSWORD`, optional `CAPTURE_BASE_URL`, `CAPTURE_VIDEO`, `CAPTURE_NARRATION`, and `CAPTURE_EMOJI_DIR` pointing at an unpacked `@fontsource/noto-emoji` package when the host has no emoji font). `apps/web/e2e/capture/optimize.sh` shrinks the PNGs with `ffmpeg`.

The demo video is made in three steps, all in `apps/web/e2e/capture/`:

1. `narrate.py` reads the script in `captions.ts` aloud with a synthetic voice from Spain and writes one WAV per sentence. Its header has the commands. It uses the optional cloud voices of [ADR 0016](../architecture/adr/0016-server-avatar-voices.md), so it runs only by hand and sends nothing but that script.
2. `pnpm e2e:capture --project walkthrough`, with `CAPTURE_NARRATION` set to that folder, records the browser at the pace of the voice, plus the `.srt` and the times of each sentence. Without the variable the video has subtitles and no narration.
3. `node apps/web/e2e/capture/convert.mjs [video.webm] [music.mp3]` burns the subtitles, mixes the voices and the music, and writes the MP4 and the GIF excerpt. It needs `ffmpeg` with `libx264` and `libass`, or `FFMPEG` with the path of another binary. If the music changes, update its credit in `captions.ts` and in the README.
