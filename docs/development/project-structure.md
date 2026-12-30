# Project structure

The first sections describe the repository as it is now. The sections by phase, further down, record which files each phase added. For how the parts work together, see the [architecture](../architecture.md).

## Root

```txt
talkytown/
  apps/
    web/                 Next.js application and BFF
    api/                 NestJS API, Prisma schema, migrations and seed
    speech/              optional Python speech service (uv, outside the pnpm workspace)
  packages/
    shared/              types, contracts, mission catalogue, reviewed safety responses
    ai-core/             provider interface, Mock, OpenAI-compatible adapter, prompt, schema
  config/
    ai-runtime-policy.json   allowed AI destinations, timeouts and response size
  deploy/demo/           Docker Compose stack and scripts of the public demo
  docs/                  documentation (index in docs/README.md)
  scripts/               browser test runner, web start, coverage summary
  .design/               original Stitch export: screens, HTML and references
  .github/               CI, CodeQL and Dependabot
  docker-compose.yml     local PostgreSQL and, optionally, the speech service
  playwright*.config.ts  browser tests, public demo check and screenshot capture
  package.json           root scripts
  pnpm-workspace.yaml
  turbo.json
  tsconfig.base.json
  README.md
  AGENTS.md              rules for AI development tools
```

`.design/` is reference material and is not part of the build. The design rules in use are in the [design system](../design/design-system.md).

## Root scripts

| Script                        | Purpose                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `pnpm dev`                    | Start the web app and the API in development mode                               |
| `pnpm build`                  | Build all apps and packages                                                     |
| `pnpm lint`                   | Run ESLint                                                                      |
| `pnpm typecheck`              | Run the TypeScript checks                                                       |
| `pnpm format`                 | Format the repository                                                           |
| `pnpm format:check`           | Check the format without writing                                                |
| `pnpm test`                   | Run the unit, HTTP and component tests                                          |
| `pnpm test:coverage`          | The same tests with coverage thresholds                                         |
| `pnpm test:db`                | Check PostgreSQL constraints, transactions and seed reruns                      |
| `pnpm e2e`                    | Build and run the browser tests (needs `E2E_DATABASE_URL`)                      |
| `pnpm e2e:demo`               | Check a deployed demo from outside (`DEMO_BASE_URL`, optional credentials)      |
| `pnpm e2e:capture`            | Capture the README screenshots and record the demo video (throwaway stack)      |
| `pnpm db:migrate`             | Apply the committed Prisma migrations                                           |
| `pnpm db:migrate:dev`         | Create and apply a development migration                                        |
| `pnpm db:seed`                | Load the demo data; it can be repeated                                          |
| `pnpm db:verify`              | Check demo relationships, counters and XP                                       |
| `pnpm db:validate`            | Validate the Prisma schema                                                      |
| `pnpm db:studio`              | Open Prisma Studio                                                              |
| `pnpm demo:reset`             | Delete the demo adult's data and load it again (needs `DEMO_RESET_CONFIRM=yes`) |
| `pnpm gamification:catalog`   | Install or update the badge definitions                                         |
| `pnpm gamification:reconcile` | Show gamification inconsistencies; `--apply` repairs them                       |
| `pnpm speech:models`          | Download the Kokoro voice models                                                |
| `pnpm speech:dev`             | Start the speech service                                                        |
| `pnpm speech:test`            | Run its Python tests                                                            |
| `pnpm clean`                  | Delete the root `node_modules` (no package defines its own `clean` task)        |

## Apps

### `apps/web`

Next.js application.

Phase 8 structure:

- app/(public): landing, demo login and safe-use guidance.
- app/(authenticated): verified adult layout, profiles, child routes and adult routes.
- app/api: explicit same-origin BFF Route Handlers; no arbitrary catch-all proxy.
- lib/server: server-only cookie/BFF and layout identity verification.
- lib/api.ts and lib/pending.ts: typed browser transport and bounded immutable operations.
- components: reusable UI/layout/profile/conversation/gamification/missions/parent/provider/safety groups.
- public/avatars: local Luna and dedicated Max PNGs.
- test: actual Route Handler, pending-storage and React boundary tests.
- e2e: real Next/Nest/PostgreSQL/Mock journeys, controlled HTTP faults and visual/axe checks.
- scripts/run-e2e.mjs: isolated database gate, fixture ownership, production servers and cleanup.

Shared frontend-contracts.ts names existing start/list wrappers without changing wire
responses. API test/helpers/browser-fixtures.ts and browser-admin.ts are test-owned
CLI fixtures only, with no HTTP test endpoint and no production domain changes.

Responsibilities:

- Child-facing UI.
- Parent dashboard.
- AI provider settings UI.
- Design system implementation.
- API consumption.

### `apps/api`

NestJS application.

Responsibilities:

- Auth and demo login.
- Child profile management.
- Conversations.
- Missions.
- Gamification.
- Safety.
- AI provider orchestration.
- Prisma database access.
- Swagger/OpenAPI.

Database assets live in `apps/api/prisma/`:

- `schema.prisma` and ordered `migrations/` define persistence. `../prisma.config.ts` gives the Prisma CLI their paths and the database URL.
- `../src/prisma/prisma-client.ts` creates every client, in the API and in these scripts, with the `pg` driver adapter ([ADR 0025](../architecture/adr/0025-node-24-vitest-5-nestjs-12-prisma-7.md)).
- `seed.ts` runs transactional `seed-demo.ts` with deterministic `demo-history.ts` fixtures.
- `verify-seed.ts` runs read-only checks from `seed-verification.ts`.
- `test/domain-database.spec.ts`, `test/*.database-spec.ts` and `vitest.database.config.ts` provide opt-in PostgreSQL checks (`pnpm test:db`).

Phase 3 added persistence. Phase 4 adds auth, child-profiles, avatars, missions,
conversations, ai-providers, safety, gamification and progress modules under src.
Controllers expose transport; application services orchestrate; rule files hold
deterministic mission/reward/safety/vocabulary policies. common/PersistenceIds
centralizes idempotency IDs; MissionEvaluationService isolates mission strategy.

## Packages

### `packages/shared`

Shared TypeScript contracts:

- Request and response types of the API.
- Domain types, as string unions.
- Mission catalogue and reviewed safety responses.
- Inclusive mission age ranges, badge/vocabulary summaries and English vocabulary normalization.
- Initial mission/avatar/profile definitions reused by demo database seeding.

### `packages/ai-core`

AI provider abstraction:

- Provider interface.
- Conversation request/response types.
- Mock provider.
- Mock has its own runtime; cloud/local share the OpenAI-compatible adapter introduced in Phase 5.
- Safety-related types.

Phase 5 extends ai-core with pedagogical Zod schema/parser, pure prompt composition,
provider errors and the shared OpenAI-compatible adapter/transport interface.
API ai-providers owns runtime registry, configuration/test routes, SSRF URL policy,
safe fetch and the in-memory limiter. Non-secret server policy lives in
config/ai-runtime-policy.json. Existing conversations retain orchestration and
transactions with pinned-session resolution; domain rule owners remain unchanged.
Tests include local fake HTTP servers and actual PostgreSQL persistence checks.

Phase 6 extends existing safety rules/service with pure safety-responses templates.
Conversations use a prepared-operation union and content-bearing response guards.
Safety unit/HTTP/PostgreSQL suites cover contextual rules and Phase 4/5 invariants;
policy and administrative alias recovery live in docs/safety.md.

Phase 7 expands gamification with pure level/calendar/badge rules, canonical
catalog synchronization, persisted evidence linkage and historical reconciliation.
Existing conversation persistence orchestrates atomic awards and completion XP.
Response mappers/progress derive values on reads using ApplicationClock.
`prisma/sync-badge-catalog.ts` and `prisma/reconcile-gamification.ts` expose
administrative commands. Seed shares the synchronizer and preserves award provenance.
Shared API contracts include numeric level, progress catalog and EndSessionResponse.
No Prisma schema/migration or frontend files change.

## Phase 9 browser speech

`apps/web/lib/speech` owns narrow speech interfaces, capability checks, native adapters, voice selection and cancellation coordination. Feature hooks/controls stay in `components/conversation`; no new global hooks/state library. `components/parent/voice-preferences.tsx` is separate from LLM settings. `packages/shared/src/safety-response-templates.ts` holds exact reviewed presentation strings/locale only; API moderation and response selection remain unchanged. Unit/component speech fakes live in web test; Playwright fakes only replace native APIs while Next/Nest/PostgreSQL stay real. Level 1 adds no speech service, Prisma changes or ML runtime.

Level 2 adds `apps/speech`, a Python 3.12 FastAPI sidecar managed by uv (not a pnpm workspace package): `talkytown_speech/catalog.py` (fixed voice catalogue and licences), `providers/` (kokoro, pocket, edge, fake), `scripts/download_models.py` (pinned downloads) and pytest suites. `apps/api/src/speech` holds the authenticated turn-speech endpoint and sidecar client; `apps/web/lib/speech/server-synthesis.ts`, `voice-plan.ts` and `use-speech-providers.ts` hold the client adapter and fallback chain. `scripts/e2e-speech.cjs` is the Playwright stand-in for the sidecar.

## Phase 10 guided missions

- `packages/shared/src/missions.ts`: `missionCatalog` (single source of mission texts, icon and difficulty), `objectiveIndex`, `withAvatar`, `findMissionDefinition`, `initialMissions`. `conversation-contracts.ts` adds `SessionSummaryResponse`; `api-contracts.ts` extends `MissionResponse`.
- `apps/api/src/missions/mission-rules.ts`: predicates only. `mission-evaluation.service.ts` builds the provider `missionContext`. `apps/api/src/conversations/session-summary.service.ts` rebuilds the summary (route `GET /conversations/sessions/:id/summary`).
- `packages/ai-core`: `ConversationRequest.missionContext`, a data-only scenario/reaction line in `composeConversationPrompt` and a mission-aware Mock.
- `apps/web/components/missions/`: `mission-selector-card.tsx` (`MissionSelectorCard`, `DifficultyStars`), `recommended-mission.tsx` (`RecommendedMission`), `mission-header.tsx` (`MissionHeader`), `mission-celebration.tsx` (`MissionCelebration`) and `mission-summary.tsx` (`MissionSummary`). The BFF adds `app/api/conversations/sessions/[sessionId]/summary/route.ts`. The old `MissionCard` in `components/ui/talky.tsx` is removed and `BadgeIcon` is shared with the rewards screen.
- Tests: `packages/shared/src/missions.test.ts`, `apps/api/test/{missions,guided-missions.e2e,session-summary.e2e,session-summary.database}-spec`, `apps/web/test/missions.test.tsx`, and the Playwright spec `apps/web/e2e/missions.spec.ts` (uses the `./speech-test` fixture).
- No Prisma schema or migration change. See [ADR 0017](../architecture/adr/0017-guided-mission-catalogue.md).

## Phase 11 adult panel and progress

- API: `GET /child-profiles/:id/learning-report?weekStart=YYYY-MM-DD` (`LearningReportResponse`) and `GET /child-profiles/:id/sessions?cursor&limit` (`SessionListResponse`), derived from existing tables with no Prisma migration. A pure `correctionPattern()` reduces corrections to the differing span; patterns are screened by `SafetyService` at the response boundary. Types live in `packages/shared/src/api-contracts.ts`.
- Web routes: `apps/web/app/(authenticated)/adult/page.tsx` (loads the profiles' progress in parallel and links «Seguridad y privacidad»), `adult/profiles/[profileId]/page.tsx` (progress panel), `adult/profiles/[profileId]/sessions/page.tsx` (paginated list, «Cargar más») and `adult/profiles/[profileId]/sessions/[sessionId]/page.tsx` (summary and collapsed conversation).
- BFF routes: `apps/web/app/api/child-profiles/[profileId]/learning-report/route.ts` and `apps/web/app/api/child-profiles/[profileId]/sessions/route.ts`. The conversation reuses the existing turns route.
- Components in `apps/web/components/parent/`: `ProgressStatCards`, `WeeklySummary`, `MissionsProgress`, `PracticedWords`, `FrequentErrors`, `LatestBadges`, `RecentActivity`, `AdultSessionsScreen`, `AdultSessionScreen`, `AdultSessionSummary` and `ConversationPreview`; date and label helpers in `apps/web/lib/adult-progress.ts`.
- Mock and seed: the `packages/ai-core` Mock corrects «I likes», «I has», «a» before a short list of English vowel words and «he/she/it like» (not after auxiliaries such as «does»); the demo seed gives Sofia corrected turns in the current and previous week.
- Tests: API unit/HTTP/PostgreSQL specs for the report and session list, `apps/web/test` component and BFF tests and the Playwright spec `apps/web/e2e/adult-progress.spec.ts`.
- See [ADR 0019](../architecture/adr/0019-adult-learning-report.md) and the [Phase 11 contracts](../api/phase11-adult-progress-contracts.md).

## Phase 12 testing and quality

- Coverage: `@vitest/coverage-v8` in `apps/api`, `apps/web`, `packages/shared` and `packages/ai-core`, configured in each `vitest.config.ts` (thresholds per package). Root `pnpm test:coverage` runs the Turborepo task `test:coverage`; output goes to `coverage/` in each package.
- Tests added: `apps/api/test/dto-validation.spec.ts`, the badge threshold table in `apps/api/test/gamification-rules.spec.ts`, schema and provider-failure cases in `packages/ai-core/src/ai-response.schema.test.ts` and `apps/api/test/real-provider.e2e-spec.ts`, web screen tests in `apps/web/test/` and the smoke journey `apps/web/e2e/smoke.spec.ts`.
- `scripts/coverage-summary.mjs`: writes the coverage table to the GitHub job summary.
- `eslint.config.mjs`: adds `eslint-plugin-react-hooks` and `eslint-plugin-jsx-a11y` for `apps/web/**/*.{ts,tsx}`.
- `.github/workflows/ci.yml` (hardened), `.github/workflows/codeql.yml` and `.github/dependabot.yml`.
- Docs: [testing strategy](testing-strategy.md) and [ADR 0020](../architecture/adr/0020-quality-gates.md).
- `apps/web` runs Next.js 16 (Turbopack) and React 19 ([ADR 0021](../architecture/adr/0021-nextjs-16-upgrade.md)): pages, route handlers and the BFF `handler` in `lib/server/bff.ts` await `params` and `cookies()`; `lib/use-latest.ts` keeps mount effects on the latest callback. `next-env.d.ts` is generated and not tracked; `pnpm typecheck` creates it with `next typegen`.
- No Prisma schema or migration change.

## Phase 13 deployment

- `apps/api/Dockerfile` (targets `runtime` and `migrate`), `apps/web/Dockerfile` and the root `.dockerignore`; `apps/api/scripts/migrate-and-seed.sh` is the one-shot migration job. `apps/web/next.config.mjs` adds the security headers and enables `output: "standalone"` only when `NEXT_OUTPUT=standalone`.
- `deploy/demo/`: the compose stack (`docker-compose.yml`, `.env.example`), `lib.sh`, `init-env.sh`, `set-password.sh`, `hash-password.mjs`, `deploy.sh`, `logs.sh`, `down.sh`, `reset-demo.sh` and its README. `.env` and `models/` are git-ignored.
- API: `apps/api/src/config/rate-limits.ts`, the demo credential check in `auth`, `/health/ready`, `apps/api/prisma/reset-demo.ts` (`pnpm demo:reset`) and `apps/api/test/deploy-hash-password.spec.ts`.
- Playwright configs beside `playwright.config.ts`: `playwright.demo.config.ts` (`pnpm e2e:demo`, spec `apps/web/e2e/demo-public.spec.ts`) and `playwright.capture.config.ts` (`pnpm e2e:capture`, `apps/web/e2e/capture/`). Both are ignored by `pnpm e2e`.
- CI: the non-required job `Docker images` in `.github/workflows/ci.yml` builds the three images for amd64.
- Docs: [deployment guide](../deployment.md), [ADR 0022](../architecture/adr/0022-demo-credentials-rate-limiting-and-production-defaults.md), [ADR 0024](../architecture/adr/0024-demo-container-deployment.md), `docs/screenshots/` and the [Phase 13 report](phase13-implementation-report.md).
- No Prisma schema or migration change.
