# TalkyTown

[![CI](https://github.com/Ferveloper/talky-town/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/Ferveloper/talky-town/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Ferveloper/talky-town/actions/workflows/codeql.yml/badge.svg?branch=develop)](https://github.com/Ferveloper/talky-town/actions/workflows/codeql.yml)

**TalkyTown** is a gamified AI language learning web application for children aged 5 to 12.

The goal of the project is to let children practice English through friendly AI avatars, guided missions, free conversation, gentle corrections, XP, badges and visible learning progress.

This repository is being developed as a Master's Final Project. It prioritizes a professional, demonstrable and well-documented MVP over an oversized unfinished product.

---

## 1. Product vision

TalkyTown is a playful digital town where children can practice English by talking to friendly AI avatars.

The first MVP focuses on:

- Children aged **5 to 12**.
- Spanish-speaking children learning **English**.
- A web application.
- A safe and child-friendly experience.
- Conversation with AI avatars.
- Guided missions and free talk.
- XP, badges, streaks and progress.
- AI provider abstraction, including mock, cloud and local OpenAI-compatible providers.

---

## 2. MVP scope

The first version should allow an evaluator or user to:

1. Enter the app using demo mode.
2. Select or create a child profile.
3. Choose an avatar.
4. Start a free conversation or guided mission.
5. Interact with the avatar by text.
6. Optionally use basic voice input/output if available.
7. Receive friendly language corrections.
8. Gain XP.
9. Unlock basic badges.
10. Review learning progress from a parent dashboard.
11. Switch or configure AI providers.
12. Run the project locally with clear documentation.
13. Access a deployed demo if available.

---

## 3. Tech stack

| Layer       | Technology                          |
| ----------- | ----------------------------------- |
| Monorepo    | pnpm workspaces + Turborepo         |
| Frontend    | Next.js + TypeScript                |
| UI          | Tailwind CSS + shadcn/ui            |
| Animation   | Framer Motion / Lottie              |
| Backend     | NestJS + TypeScript                 |
| Database    | PostgreSQL                          |
| ORM         | Prisma                              |
| AI          | OpenAI-compatible provider adapters |
| Testing     | Vitest + Supertest                  |
| E2E         | Playwright                          |
| Local infra | Docker Compose                      |
| Deploy      | Docker Compose + Tailscale Funnel   |

---

## 4. Repository structure

```txt
talkytown/
  apps/
    web/                 # Next.js frontend
    api/                 # NestJS backend
  packages/
    shared/              # Shared TypeScript types, DTOs and utilities
    ai-core/             # AI provider interfaces and adapters
  docs/
    product-scope.md
    ux-flow.md
    development/
    design/
    architecture/
    api/
    setup/
  docker-compose.yml
  pnpm-workspace.yaml
  package.json
  turbo.json
  README.md
  AGENTS.md
```

---

## 5. Local development

### 5.1 Prerequisites

- Node.js 20.9+
- pnpm 9+
- Docker and Docker Compose
- Git

### 5.2 Install dependencies

```bash
pnpm install
```

### 5.3 Configure environment

```bash
cp .env.example .env
```

Set a private `JWT_SECRET` of at least 32 characters in `.env`. Runtime startup
requires it; no secret is generated automatically. Tests inject a deterministic
test secret. Other example defaults work with the included Compose database.

### 5.4 Start PostgreSQL

```bash
docker compose up -d --wait postgres
```

TalkyTown PostgreSQL listens on `localhost:55432` (container port 5432), leaving
native Windows PostgreSQL on 5432 untouched. To choose another host port, set
`POSTGRES_PORT` in `.env` and update the port in `DATABASE_URL` to match.

### 5.5 Run migrations and seed

```bash
pnpm db:migrate
pnpm db:seed
pnpm db:verify
```

### 5.6 Start development

```bash
pnpm dev
```

Expected apps:

- Web: `http://localhost:3000`
- API: `http://localhost:3001`
- API docs: `http://localhost:3001/docs`
- Health: `http://localhost:3001/health` (liveness) and `http://localhost:3001/health/ready` (checks the database)

The database scripts load defaults from `.env.example` and override them with `.env`
when present, so the first local run works with the included Docker Compose
PostgreSQL settings.

Existing `.env` files from Phase 2 must update their database URL from port 5432 to
55432 when using this Compose service. No database reset or volume deletion is needed.

---

## 6. Root scripts

| Script                | Purpose                                                                    |
| --------------------- | -------------------------------------------------------------------------- |
| `pnpm dev`            | Start all development apps                                                 |
| `pnpm build`          | Build all apps/packages                                                    |
| `pnpm test`           | Run all tests                                                              |
| `pnpm test:coverage`  | Run unit/HTTP/component tests with coverage thresholds                     |
| `pnpm test:db`        | Verify PostgreSQL constraints and seed reruns                              |
| `pnpm lint`           | Run linting                                                                |
| `pnpm format`         | Format the repository                                                      |
| `pnpm format:check`   | Check formatting without writing                                           |
| `pnpm db:migrate`     | Run Prisma migrations in the API app                                       |
| `pnpm db:migrate:dev` | Create/apply a development Prisma migration                                |
| `pnpm db:seed`        | Seed demo data                                                             |
| `pnpm demo:reset`     | Wipe the demo adult's data and re-seed (needs `DEMO_RESET_CONFIRM=yes`)    |
| `pnpm db:verify`      | Check demo relationships, counters and XP                                  |
| `pnpm db:validate`    | Validate the Prisma schema                                                 |
| `pnpm db:studio`      | Open Prisma Studio                                                         |
| `pnpm typecheck`      | Run TypeScript checks                                                      |
| `pnpm e2e`            | Build and run isolated real browser acceptance (E2E_DATABASE_URL required) |
| `pnpm e2e:demo`       | Check a deployed demo from outside (`DEMO_BASE_URL`, optional credentials) |
| `pnpm e2e:capture`    | Capture the README screenshots and the walkthrough video (throwaway stack) |

---

## 7. AI providers

TalkyTown must support provider abstraction from the beginning.

Initial providers:

| Provider                  | Purpose                                         |
| ------------------------- | ----------------------------------------------- |
| `mock`                    | Demo, tests and no-cost evaluation              |
| `openai-compatible-cloud` | Cloud LLM provider                              |
| `local-openai-compatible` | Ollama / LM Studio using configurable `baseUrl` |

Phase 5 registers Mock and real cloud/local runtimes sharing one OpenAI-compatible
Chat Completions adapter. Adult-scoped AiProviderConfig selects the provider and
stores non-secret URL/model. Environment holds AI_CLOUD_API_KEY and optional
AI_LOCAL_API_KEY only; server destinations/limits are authorized in
config/ai-runtime-policy.json. Default policy permits local loopback servers and
no cloud origin. Configure/test/activate through Swagger; activation checks key
presence but only test/inference verifies it. Existing sessions retain their
provider/model. Real failures return controlled errors without Mock substitution.

---

## 8. Safety principles

TalkyTown is designed for children, so the application must follow these principles:

- Do not ask children for personal data.
- Use aliases instead of real names.
- Do not store raw audio by default.
- Redirect unsafe or inappropriate topics.
- Use age-adapted prompts.
- Keep corrections friendly and motivational.
- Provide safe error/retry guidance for AI failures and graceful voice fallbacks; switching to Mock requires explicit adult selection for new sessions.
- Keep parent controls separate from the child experience.

---

## 9. Design references

Design assets and Stitch exports should be placed under:

```txt
docs/design/
  stitch/
  references/
  contact-sheets/
```

The UI implementation should follow the visual direction defined in:

- `docs/product-scope.md`
- `docs/ux-flow.md`
- `docs/design/design-system.md`
- Stitch screen exports

---

## 10. Documentation required for the Master's Final Project

The final delivery should include:

- Complete `README.md`
- Public GitHub repository, preferably
- Installation and execution instructions
- Project structure
- Main features
- Deployment URL, if available
- Slides URL or slides file
- Demo user credentials
- Screenshots or demo video
- Limitations and roadmap

---

## 11. Current phase

Current phase: **Phase 13 - Deployment** (the public demo is live, see [Phase 13](#phase-13--public-demo)). The list below is the Phase 8 outcome, kept for reference.

Phase 8 outcome:

- Explicit-secret demo authentication and adult ownership.
- Child profiles with learningLevel proficiency and selected avatar.
- Eligible missions, sessions, safe text/transcribed-voice messages and Mock responses.
- Request-ID idempotency, atomic ledger rewards, vocabulary and basic badges.
- Deterministic three-step mission progression and ledger-derived progress.
- Database-authoritative provider configuration/selection and controlled runtime errors.
- Real cloud/local inference, strict pedagogical JSON validation and safe native fetch.
- Provider/model pinning, active-session URL protection and deterministic offline tests.
- Existing Prisma schema, mission/reward/safety/provider architecture preserved.
- Spanish functional frontend: demo login, profiles, missions, text conversation, summary, rewards and adult views.
- HttpOnly-cookie BFF, bounded immutable retries, safe history restoration and deduplicated celebrations.
- Adult provider save, activate and live test as separate explicit actions; login preserves selection.
- Local Quicksand/Luna/Max assets, responsive keyboard-accessible screens and reduced motion.
- Contextual EN/ES guardrails, Spanish distress support and safe historical response boundaries.
- Derived numeric levels, Madrid streaks, seven event-based badges and stable completion rewards.
- Independent badge catalog synchronization and dry-run/apply historical reconciliation.

See [safety policy and historical alias recovery](docs/safety.md) and
[Phase 6 acceptance](docs/development/phase6-child-safety-checklist.md).

See [domain model](docs/architecture/domain-model.md),
[Phase 4 checklist](docs/development/phase4-functional-backend-checklist.md),
[backend contracts](docs/api/phase4-backend-contracts.md),
[Swagger walkthrough](docs/setup/phase4-demo-walkthrough.md) and
[local development](docs/setup/local-development.md).

The demo seed includes Sofia (age 9, 155 XP), Leo (age 6, 35 XP), Luna, Max,
four missions and seven badge definitions, plus six sessions, 36 turns, 21 XP
events, eight badge awards and eight vocabulary items. Historical practice dates are
fixed in May 2026; current streaks are derived using Europe/Madrid calendar dates.
Since Phase 11 Sofia also has two free-talk sessions with gentle corrections ("I likes",
"I has", "a apple"), dated relative to the seed clock on Wednesday of the previous Madrid
week and in the current week, so the adult learning report shows weekly activity and
frequent errors. Re-running the seed on a later day moves those two sessions.
Phase 4 added functional backend APIs. Phase 5 added real provider execution.
Phase 8 integrates the functional frontend. Automated acceptance is separate from the
required manual real-runtime validation; do not claim final Phase 5 completion
until that evidence is recorded.
learningLevel is learner proficiency and never recalculated from XP. Phase 7 adds
separate numeric gamification levels, current streaks and seven event-based badges.
XP remains ledger-authoritative; badges grant no bonus XP. Speech remains deferred to Phase 9.

The demo adult is shared, with fictional profiles and no visitor privacy isolation.
Since Phase 13 the public deployment restricts access with credentials instead (see below).
Login never activates Mock implicitly. Existing conversations keep their provider/model.
See the [frontend walkthrough](docs/setup/phase8-frontend-walkthrough.md),
[Phase 8 implementation report and evidence](docs/development/phase8-implementation-report.md),
[BFF decision](docs/architecture/adr/0013-frontend-bff-and-demo-session.md) and
[retry/retention decision](docs/architecture/adr/0014-frontend-replay-and-celebrations.md).

Browser acceptance requires a separate loopback PostgreSQL database ending in \_e2e:
set E2E_DATABASE_URL, install Chromium with pnpm exec playwright install chromium,
then run pnpm e2e. The runner builds real apps on ports 3200/3201 and cleans only
its uniquely owned fictional fixtures. Do not reset the development database.

Phase 7: [API and badge criteria](docs/api/phase7-gamification-contracts.md),
[Mock walkthrough and administration](docs/setup/phase7-gamification-walkthrough.md),
[acceptance checklist](docs/development/phase7-gamification-checklist.md),
[gamification ADR](docs/architecture/adr/0012-gamification-levels-streaks-and-achievements.md).

Install canonical badge definitions independently of demo data with
`pnpm gamification:catalog`. Preview historical repairs with
`pnpm gamification:reconcile`; add `--apply` to persist repairs, optionally scoped
with `--child-profile-id ID`. Reconciliation never creates XP or invokes AI.

---

Phase 5: [provider contracts](docs/api/phase5-provider-contracts.md),
[Ollama/LM Studio/cloud walkthrough and live gate](docs/setup/phase5-real-provider-walkthrough.md),
[acceptance checklist](docs/development/phase5-real-providers-checklist.md).

## 12. License

This project uses the license defined in `LICENSE`.

## Phase 9 — Essential browser voice

The conversation supports explicit, bounded browser recognition, editable transcription and manual local-voice playback. Local-only is the default and requires verified on-device support plus an already-installed language pack. An adult may explicitly choose browser-service recognition in **Adultos** after reading that audio may leave the device. This memory-only demo choice resets on reload/logout/identity change; it is not verified legal parental consent. Typing always works without speech.

No audio is persisted. Unconfirmed recognition stays in memory; confirmed submitted text is an ordinary message, including accepted server history and up to 15-minute scoped pending sessionStorage retention. No complete browser transcript history is stored. Voice does not grant extra XP. See [voice walkthrough](docs/setup/phase9-voice-walkthrough.md), [ADR 0015](docs/architecture/adr/0015-essential-browser-voice.md) and [acceptance evidence](docs/development/phase9-implementation-report.md). Level 2 adds optional server avatar voices.

### Phase 9 Level 2 — Enhanced avatar voices

An optional Python sidecar (`apps/speech`) voices stored, safety-reviewed avatar replies with Kokoro (local CPU, default automatic choice), Pocket TTS (local CPU, gated weights) or, only after an explicit adult choice, Microsoft Edge online voices through the unofficial edge-tts library. The browser sends identifiers only; audio is never stored and Replay audio lives in memory. Failures fall back to local browser voices and then text, never to the cloud. Without the sidecar the Level 1 experience is unchanged. Setup: `pnpm speech:models` and `pnpm speech:dev`; see [enhanced voices](docs/setup/phase9-enhanced-voices.md) and [ADR 0016](docs/architecture/adr/0016-server-avatar-voices.md).

## Phase 10 — Guided missions

The four MVP missions (Meet a New Friend, Animal Adventure, Ice Cream Shop, Space Explorer) now guide the child step by step. A shared catalogue (`packages/shared/src/missions.ts`) holds every mission text; the API evaluates three deterministic objectives per mission and remains the only authority for progress, XP and badges. The child home recommends the next mission, `/missions` lists the missions for the child's age with difficulty, XP and «Completada», the conversation header shows the current objective, an English hint and a checklist, and the session summary (XP breakdown, objectives, badges, practiced words and a «Recuerda» tip) is rebuilt from stored data through `GET /conversations/sessions/:id/summary`, so it survives a reload. The Mock provider replies with mission-aware, deterministic text. A child may now say their first name ("My name is Leo"); surnames, full names, school, address and the other sensitive data stay blocked, and the avatar never asks for a name.

No Prisma migration. See the [Phase 10 mission contracts](docs/api/phase10-mission-contracts.md), [ADR 0017 (mission catalogue)](docs/architecture/adr/0017-guided-mission-catalogue.md), [ADR 0018 (first names)](docs/architecture/adr/0018-child-may-say-first-name.md), the [safety policy](docs/safety.md#phase-10-first-names-in-guided-missions) and the [Phase 10 implementation report](docs/development/phase10-implementation-report.md).

## Phase 11 — Adult panel and progress

The adult panel now explains what the child practised: a Monday–Sunday weekly summary in Europe/Madrid (no weekly goal), practised words, missions, latest badges, an «Área de mejora» card with aggregated correction patterns from the last 30 days and recent activity. Sessions are listed with «Cargar más»; a session shows its educational summary and loads the conversation only when the adult presses «Ver conversación». The Mock corrects common mistakes («I likes → I like») so the demo shows patterns without API keys.

No Prisma migration. See the [Phase 11 adult progress contracts](docs/api/phase11-adult-progress-contracts.md), [ADR 0019 (adult learning report)](docs/architecture/adr/0019-adult-learning-report.md), the [safety policy](docs/safety.md#phase-11-adult-facing-text) and the [Phase 11 implementation report](docs/development/phase11-implementation-report.md).

## Phase 12 — Testing and quality

The project now shows its quality on GitHub. Coverage (`@vitest/coverage-v8`) runs with per-package baseline thresholds through `pnpm test:coverage`; the roadmap checklist is covered by DTO validation, badge threshold, AI response and provider failure tests, web screen tests and a smoke E2E (demo login, existing profile, mission, message, XP). ESLint adds `react-hooks` and `jsx-a11y` rules for the web app. CI runs lint, formatting, types, coverage, `pnpm audit`, PostgreSQL tests, build, the speech sidecar and the browser suite with `coverage-report` and `playwright-report` artifacts; CodeQL and Dependabot are enabled, and `develop` requires a pull request and green checks.

To pass the dependency audit the web app moved to Next.js 15 and React 19 (async `cookies()` and route `params`), and after the phase to Next.js 16 with Turbopack, which fixes a React fault that could leave a click without navigation ([ADR 0021](docs/architecture/adr/0021-nextjs-16-upgrade.md)). There is no product change, Prisma migration or provider change. See the [testing strategy](docs/development/testing-strategy.md), [ADR 0020 (quality gates)](docs/architecture/adr/0020-quality-gates.md) and the [Phase 12 implementation report](docs/development/phase12-implementation-report.md).

## Phase 13 — Public demo

The project is deployed as a public, evaluable demo: **https://vnic-devenger.taild97742.ts.net** (Docker Compose on a VPS behind Tailscale Funnel). It runs the mock AI provider only, so it needs no AI keys, and the Kokoro server voice. The demo adult is shared and holds fictional data only; use aliases, never real names.

### Usuario demo

The demo is private: the login asks for an e-mail and a password. The evaluator receives them from the author through a private channel; they are not stored in this repository. Without them the site only shows the login, the safety guide and the landing page. Login attempts are limited to five per minute per client.

### Ejecución con Docker

The same stack runs on any machine with `docker` (or rootless `podman`) and `docker-compose` 1.29+:

```bash
cd deploy/demo
./init-env.sh http://127.0.0.1:3100   # random secrets and .env
./set-password.sh                     # hidden prompt, stores only a hash
./deploy.sh <git-ref>                 # build, migrate, start, health checks
```

Then open `http://127.0.0.1:3100`. Redeploys, password changes, `reset-demo.sh`, Funnel, logs, rollback and troubleshooting are in the [deployment guide](docs/deployment.md) and the [stack README](deploy/demo/README.md). Decisions: [ADR 0022](docs/architecture/adr/0022-demo-credentials-rate-limiting-and-production-defaults.md) and [ADR 0024](docs/architecture/adr/0024-demo-container-deployment.md). A deployed demo is checked from outside with `pnpm e2e:demo`.

### Screenshots

Captured with `pnpm e2e:capture` from a throwaway password-mode stack, desktop 1280×800 and mobile 390×844, with fictional aliases only. The scripted walkthrough video is kept outside git.

| Screen                             | Desktop                                                                  | Mobile                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Login                              | [desktop](docs/screenshots/desktop-01-login.png)                         | [mobile](docs/screenshots/mobile-01-login.png)                         |
| Child home                         | [desktop](docs/screenshots/desktop-02-child-home.png)                    | [mobile](docs/screenshots/mobile-02-child-home.png)                    |
| Mission picker                     | [desktop](docs/screenshots/desktop-03-mission-picker.png)                | [mobile](docs/screenshots/mobile-03-mission-picker.png)                |
| Conversation: correction and voice | [desktop](docs/screenshots/desktop-04-conversation-correction-voice.png) | [mobile](docs/screenshots/mobile-04-conversation-correction-voice.png) |
| Rewards: XP and badges             | [desktop](docs/screenshots/desktop-05-rewards.png)                       | [mobile](docs/screenshots/mobile-05-rewards.png)                       |
| Parent dashboard                   | [desktop](docs/screenshots/desktop-06-parent-dashboard.png)              | [mobile](docs/screenshots/mobile-06-parent-dashboard.png)              |
| Parent: profile progress           | [desktop](docs/screenshots/desktop-07-parent-profile-progress.png)       | [mobile](docs/screenshots/mobile-07-parent-profile-progress.png)       |
| Parent: AI providers               | [desktop](docs/screenshots/desktop-08-ai-providers.png)                  | [mobile](docs/screenshots/mobile-08-ai-providers.png)                  |

![Conversation with a correction and the server voice controls](docs/screenshots/desktop-04-conversation-correction-voice.png)

![Parent dashboard](docs/screenshots/desktop-06-parent-dashboard.png)

See the [Phase 13 implementation report](docs/development/phase13-implementation-report.md).
