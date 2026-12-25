# Testing strategy

This document explains how TalkyTown is tested, where each kind of test lives, how to run it and how a reviewer can check the evidence on GitHub. It was written in Phase 12 («Testing and quality»). Decisions behind the gates are in [ADR 0020](../architecture/adr/0020-quality-gates.md).

## Principles

- **Deterministic.** Automated tests never call a real AI provider, a real speech API or the network. The AI layer uses the Mock provider or a local fake OpenAI-compatible server (`apps/api/test/helpers/fake-openai-server.ts`). Speech uses fakes (`apps/web/test/speech-fakes.ts`, `apps/web/e2e/speech-fakes.ts`, `scripts/e2e-speech.cjs`).
- **No silent fallback.** A failing real provider produces a controlled error, writes nothing and awards no XP. It is never replaced by the Mock (AGENTS.md section 7).
- **Server authority.** XP, badges and mission progress are asserted through the API and the ledger, never taken from provider output.
- **Fictional data only.** Fixtures use aliases and fictional names. Browser artifacts contain no real data and traces stay off.
- **Isolated databases.** Default tests need no PostgreSQL. Playwright only accepts a database whose name ends in `_e2e`. `test:db` uses the one in `DATABASE_URL` and resets its demo adult, so point it at a [database of its own](../setup/local-development.md#database-development).

## Test pyramid

| Layer                    | Where                                                                   | Tooling                                                 | What it proves                                                                   |
| ------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Shared contracts         | `packages/shared/src/*.test.ts`                                         | Vitest                                                  | Mission catalogue, vocabulary normalization, contracts and safety templates      |
| AI core                  | `packages/ai-core/src/*.test.ts`                                        | Vitest                                                  | Mock provider, strict response schema, parser, prompt, OpenAI-compatible runtime |
| API unit and rules       | `apps/api/test/*.spec.ts`                                               | Vitest                                                  | Pure domain rules (XP, levels, badges, safety, missions, report), DTO validation |
| API HTTP                 | `apps/api/test/*.e2e-spec.ts`                                           | Vitest + Supertest + in-memory Prisma (`memory-prisma`) | Controllers, guards, validation, error codes and flows without PostgreSQL        |
| API on PostgreSQL        | `apps/api/test/*.database-spec.ts`, `vitest.database.config.ts`         | Vitest + real PostgreSQL (`pnpm test:db`)               | Constraints, transactions, seed reruns, ledger reconciliation                    |
| Web components and BFF   | `apps/web/test/*.test.{ts,tsx}`                                         | Vitest + Testing Library                                | Screens, components, BFF routes, speech, retries and pending-message handling    |
| Browser acceptance (E2E) | `apps/web/e2e/*.spec.ts`, `playwright.config.ts`, `scripts/run-e2e.mjs` | Playwright (5 projects) + axe                           | The real web, API and PostgreSQL together, accessibility and responsive layouts  |
| Speech sidecar           | `apps/speech/tests/*.py`                                                | pytest + ruff                                           | Python sidecar service, providers (fakes) and scripts                            |

The Playwright projects are `desktop` (1440x900), `tablet` (768x1024), `tablet-landscape` (1024x768), `mobile` (390x844) and `mobile-small` (360x800). They run serially with one worker against a build of the real apps on ports 3200 and 3201 (3202 for the speech stand-in); 3100 is reserved for the Funnel demo.

Most tests sit in the lower layers because they are fast and precise. The browser layer is kept for journeys, layout and accessibility.

## Roadmap checklist to test files

The Phase 12 roadmap lists what must be covered. Files marked «Phase 12» are added or extended in this phase.

| Roadmap item                                      | Test files                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain: XP, levels and badges                     | `apps/api/test/gamification-rules.spec.ts` (Phase 12: threshold table per badge), `apps/api/test/gamification.spec.ts`, `apps/api/test/gamification-reconciliation.spec.ts`, `apps/api/test/gamification.e2e-spec.ts`, `apps/api/test/gamification.database-spec.ts`, `apps/api/test/missions.spec.ts`                                    |
| AI: Mock provider                                 | `packages/ai-core/src/mock-ai-provider.test.ts`, `packages/ai-core/src/conversation-prompt.test.ts`                                                                                                                                                                                                                                       |
| AI: invalid provider response                     | `packages/ai-core/src/ai-response.schema.test.ts` (Phase 12: missing fields, invalid `avatarEmotion`, vocabulary limits), `packages/ai-core/src/ai-response.parser.test.ts`, `packages/ai-core/src/openai-compatible.provider.test.ts`                                                                                                    |
| AI: controlled provider failure, no Mock fallback | `packages/ai-core/src/provider-errors.test.ts`, `apps/api/test/real-provider.e2e-spec.ts` (Phase 12: failure leaves no turn, no XP and no Mock reply), `apps/api/test/real-provider.database-spec.ts`, `apps/api/test/ai-providers.spec.ts`, `apps/web/test/conversation.test.tsx` (Phase 12: friendly message and «Reintentar» on a 502) |
| Safety: unsafe input                              | `apps/api/test/safety.spec.ts`, `apps/api/test/safety-catalogue.spec.ts`, `apps/api/test/phase6-safety-golden.ts`, `apps/api/test/safety.e2e-spec.ts`, `apps/api/test/safety.database-spec.ts`                                                                                                                                            |
| Safety: unsafe output                             | `apps/api/test/safety-responses.spec.ts`, `apps/api/test/safety.e2e-spec.ts`, `apps/api/test/session-history.e2e-spec.ts`, `packages/shared/src/safety-response-templates.test.ts`                                                                                                                                                        |
| API: child profiles                               | `apps/api/test/child-profiles.spec.ts`, `apps/api/test/functional-backend.e2e-spec.ts`, `apps/api/test/auth.spec.ts`; `apps/api/test/avatars.e2e-spec.ts` (Phase 12: `GET /avatars` list, shape and auth)                                                                                                                                 |
| API: conversation                                 | `apps/api/test/functional-backend.e2e-spec.ts`, `apps/api/test/guided-missions.e2e-spec.ts`, `apps/api/test/session-summary.e2e-spec.ts`, `apps/api/test/session-history.e2e-spec.ts`, `apps/api/test/speech.e2e-spec.ts`                                                                                                                 |
| API: progress                                     | `apps/api/test/learning-report.e2e-spec.ts`, `apps/api/test/learning-report-rules.spec.ts`, `apps/api/test/learning-report.database-spec.ts`, `apps/api/test/gamification.e2e-spec.ts`                                                                                                                                                    |
| DTO validation                                    | `apps/api/test/dto-validation.spec.ts` (Phase 12: the 9 DTOs, valid, invalid and overposting cases); HTTP 400 cases for `SetActiveAiProviderDto` and `ListTurnsQueryDto` (Phase 12, in `apps/api/test/functional-backend.e2e-spec.ts`)                                                                                                    |
| Frontend: main flow                               | `apps/web/test/conversation.test.tsx`, `apps/web/test/missions.test.tsx`, `apps/web/test/profile-recovery.test.tsx`, `apps/web/test/bff.test.ts`, `apps/web/test/pending.test.ts`; Phase 12 adds `apps/web/test/public-screens.test.tsx`, `profiles-screens.test.tsx`, `rewards-screen.test.tsx` and `provider-settings.test.tsx`         |
| E2E smoke: login, profile, mission, message, XP   | `apps/web/e2e/smoke.spec.ts` (Phase 12), `apps/web/e2e/child-journey.spec.ts`, `apps/web/e2e/missions.spec.ts`, `apps/web/e2e/adult-progress.spec.ts`, `apps/web/e2e/visual-accessibility.spec.ts`                                                                                                                                        |

The smoke spec reuses the demo-seeded Sofia profile and changes its XP, sessions and missions, so no other spec may depend on Sofia's seeded figures.

## Commands

| Command                                            | What it runs                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `pnpm test`                                        | All unit, HTTP and component tests through Turborepo. No PostgreSQL needed.                    |
| `pnpm test:coverage`                               | The same tests with `@vitest/coverage-v8` and the per-package thresholds.                      |
| `pnpm test:db`                                     | PostgreSQL integration specs, on a migrated and seeded database of their own (`DATABASE_URL`). |
| `pnpm e2e`                                         | Builds the apps and runs Playwright (needs `E2E_DATABASE_URL`, a `_e2e` database).             |
| `pnpm speech:test`                                 | Python pytest suite of the speech sidecar.                                                     |
| `pnpm lint`, `pnpm format:check`, `pnpm typecheck` | Static checks, including `react-hooks` and `jsx-a11y` for `apps/web`.                          |
| `pnpm audit --prod --audit-level=high`             | Known vulnerabilities in production dependencies.                                              |

Coverage reports are written to `coverage/` in each package: `text-summary` in the terminal, `json-summary`, `lcov` and `html` on disk. Open `coverage/index.html` for the browsable view.

## Continuous integration

Workflow `.github/workflows/ci.yml` runs on every pull request and push to `main` and `develop`. A new push to the same pull request cancels the previous run.

| Job                            | What it proves                                                                                                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Validate`                     | Lint, formatting, types, migrations and seed on a clean PostgreSQL, `pnpm audit`, unit/HTTP/component tests with coverage thresholds, `test:db` and a production build |
| `Speech sidecar (Python 3.12)` | `ruff check`, `ruff format --check` and pytest for `apps/speech` with fakes, no models downloaded                                                                      |
| `Browser acceptance`           | Real apps and PostgreSQL in Chromium: 5 viewports, the smoke journey and axe accessibility checks                                                                      |
| `CodeQL` (`codeql.yml`)        | Static security analysis of JavaScript/TypeScript and Python, on pull requests, pushes to `develop` and weekly                                                         |

The JavaScript jobs run Node.js 24, the same major as the container images; the repository supports Node.js 22.12 or later. The required check is still called `Browser acceptance (Node 20 / Linux)`, because branch protection matches that name. Jobs have `timeout-minutes` and the workflow uses read-only `contents` permission. `Browser acceptance` needs `Validate` to pass first.

## Coverage policy

- Coverage uses `@vitest/coverage-v8` in `apps/api`, `apps/web`, `packages/shared` and `packages/ai-core`.
- Each package has thresholds for lines, branches, functions and statements. The value is the baseline measured in Phase 12, rounded down to a whole number. Current values are in the [Phase 12 report](phase12-implementation-report.md).
- Vitest 5 measures V8 coverage through the syntax tree of each file, so it counts real statements instead of lines of text. The totals are much smaller than in the Phase 12 report and the percentages cannot be compared with it. The thresholds did not change.
- Thresholds only go up (ratchet). A change that lowers a threshold needs a written reason in the pull request.
- Coverage is a floor against regressions, not a goal. A test that executes code without asserting behavior does not count as evidence.
- `test:db` and the Python sidecar have no coverage measurement. Their value is shown by the roadmap matrix above. This is deliberate and listed as out of scope.

## How a reviewer reads the evidence on GitHub

1. Open the README and check the CI and CodeQL badges (branch `develop`).
2. Open **Actions** and select the CI run of the pull request or of `develop`. All four checks must be green.
3. In `Validate`, open the **job summary**: it shows a coverage table per package (lines, branches, functions, statements) and the threshold.
4. Download the artifact `coverage-report` for the full HTML and `lcov` reports.
5. In `Browser acceptance`, download `playwright-report` (HTML report and failure screenshots of fictional data).
6. Open **Security → Code scanning** for CodeQL alerts. Open **Pull requests** filtered by `dependencies` for Dependabot updates.
7. Open **Settings → Branches** (or `gh api repos/Ferveloper/talky-town/branches/develop/protection`) to see the required checks on `develop`.

Artifacts are kept for 7 days. After that, the run logs and the job summary remain.

## Adding tests

- Put pure rules in `apps/api/test/*.spec.ts`, HTTP behavior in `*.e2e-spec.ts` with `test/helpers/test-app.ts` and `memory-prisma.ts`, and persistence behavior in `*.database-spec.ts`.
- Reuse `fake-openai-server.ts` for provider behavior and `adult-fixtures.ts` or `browser-fixtures.ts` for fixtures. Use fixed dates and IDs, or inject `ApplicationClock`.
- Cover the failure case and the unsafe case next to the happy path.
- Run `pnpm test:coverage` before pushing and keep the thresholds green.
