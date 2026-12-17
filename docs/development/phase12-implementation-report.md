# Phase 12 testing and quality: implementation and acceptance

## Scope

Testing and quality on branch `feat/phase-12-testing-quality`, cut from `develop` at `1e0e806` (Phase 11 closed). The phase makes the quality of the project measurable and visible on GitHub: coverage with baseline thresholds, the remaining test gaps of the roadmap checklist, a smoke E2E that follows the roadmap journey, ESLint rules for React hooks and accessibility, a hardened CI, a dependency audit, Dependabot, CodeQL and protection of `develop`. No product behavior, Prisma schema, migration, provider type, XP amount or badge rule changes.

Decisions: [ADR 0020](../architecture/adr/0020-quality-gates.md) (quality gates). Strategy: [testing strategy](testing-strategy.md).

## Work packages

| WP  | Name                 | Result                                                                                                                                                                                                                                                   |
| --- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WP0 | Coverage             | `@vitest/coverage-v8` in `apps/api`, `apps/web`, `packages/shared` and `packages/ai-core`; `coverage` blocks in each `vitest.config.ts`; `test:coverage` scripts and Turborepo task; baseline thresholds, raised for `apps/web` after WP2–WP4.           |
| WP1 | API and domain tests | `dto-validation.spec.ts` for the 9 DTOs; HTTP 400 for `SetActiveAiProviderDto` and invalid `limit` and `cursor` of `ListTurnsQueryDto`; badge threshold table in `gamification-rules.spec.ts`; `GET /avatars` behavior test.                             |
| WP2 | AI tests             | Missing cases in `ai-response.schema.test.ts`; controlled provider failure with no stored turn, no XP and no Mock fallback; child-facing message and «Reintentar» on a 502 in `conversation.test.tsx`.                                                   |
| WP3 | Web component tests  | Tests for `LoginScreen`, `ProfilesScreen`, `ChildHomeScreen`, `RewardsScreen` and `ProviderSettings` in `public-screens.test.tsx`, `profiles-screens.test.tsx`, `rewards-screen.test.tsx` and `provider-settings.test.tsx`.                              |
| WP4 | E2E smoke            | `apps/web/e2e/smoke.spec.ts`: demo login, existing profile, mission, message and visible XP in the conversation and in the progress, with axe checks, in the 5 projects.                                                                                 |
| WP5 | ESLint               | `eslint-plugin-react-hooks` and `eslint-plugin-jsx-a11y` for `apps/web`; 6 findings fixed in code, no disabled rules and no inline exceptions.                                                                                                           |
| WP6 | CI and GitHub        | `ci.yml` with `concurrency`, `permissions`, `timeout-minutes`, `test:coverage`, `coverage-report` and `playwright-report` artifacts, coverage job summary and `pnpm audit`; `dependabot.yml`; `codeql.yml`; protection of `develop` applied after merge. |
| WP7 | Documentation        | `docs/development/testing-strategy.md`, ADR 0020, this report and updates to `README.md`, `docs/README.md`, `docs/development/conventions.md`, `docs/development/project-structure.md` and `docs/setup/local-development.md`.                            |

## Commits

| Commit    | Summary                                                                                |
| --------- | -------------------------------------------------------------------------------------- |
| `1d27582` | test(coverage): add v8 coverage with baseline thresholds (WP0)                         |
| `5cc06fe` | test(api): cover DTO validation, badge thresholds and GET /avatars (WP1)               |
| `293b9fc` | test(ai): harden response schema and provider failure tests (WP2)                      |
| `f95aa4e` | ci(github): add coverage report, audit, CodeQL and Dependabot (WP6)                    |
| `eb65071` | fix(deps): upgrade vulnerable production dependencies (WP6)                            |
| `99917ca` | test(web): cover friendly retry on provider 502 errors in conversation (WP2)           |
| `229fbc0` | test(web): add component tests for public, profile, rewards and provider screens (WP3) |
| `4123874` | test(e2e): add roadmap smoke journey for demo login to XP in progress (WP4)            |
| `95959cc` | chore(lint): add react-hooks and jsx-a11y rules scoped to the web app (WP5)            |
| `ac389e7` | test(coverage): raise web coverage thresholds to the new baseline (WP0)                |
| `f156a84` | test(e2e): share one axe helper that waits for the document title (WP4)                |
| `53e3f58` | test(e2e): match the Sofia profile card by exact heading in the smoke spec (review)    |
| `daa7d1f` | test(coverage): leave a small branch margin in the shared thresholds (review)          |
| `d3547f6` | ci(github): skip coverage reporting when the coverage step never ran (review)          |
| `09a4142` | fix(web): align react with the next 15 runtime (review)                                |
| `88f2791` | docs(quality): document the testing strategy and quality gates (WP7)                   |
| `dada357` | fix(web): keep the first provider edit when the card mounts late (post-merge)          |

## Behavior

| Area                | What changed                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product             | No change visible to children or adults, `jsx-a11y` found nothing; the 6 `react-hooks` fixes keep behavior. The app now runs Next.js 15 and React 19.                           |
| Coverage            | `pnpm test:coverage` fails when a package falls under its threshold. Reports: terminal summary, `json-summary`, `lcov` and HTML in `coverage/`.                                 |
| CI                  | A new push cancels the previous run of the same pull request. Jobs have time limits and read-only token permissions. `pnpm audit --prod --audit-level=high` runs in `Validate`. |
| Artifacts           | `coverage-report` (Validate) and `playwright-report` (Browser acceptance, renamed from `phase9-browser-report`), kept 7 days. Coverage table in the job summary.                |
| Security automation | Dependabot opens weekly grouped pull requests to `develop`. CodeQL analyses JavaScript/TypeScript and Python on pull requests, pushes to `develop` and weekly.                  |
| Branch `develop`    | Requires a pull request and the checks Validate, Speech sidecar, Browser acceptance and both CodeQL analyses. No required reviews. Administrators may bypass.                   |

## Decisions and deviations

- **Baseline thresholds, not fixed targets.** Each threshold is the measured baseline rounded down, raised after the new tests (ADR 0020).
- **No Python or `test:db` coverage.** Out of scope; their evidence is the roadmap matrix in the testing strategy.
- **No required reviews.** The project has one author; `enforce_admins` stays off.
- **Protection applied after merge.** Branch protection is a repository setting, applied with the owner's confirmation once CI was green on `develop`. It does not require the branch to be up to date with `develop` (`strict: false`), so open Dependabot pull requests do not need a rebase after every merge.
- **Next.js 15 and React 19.** Not planned. The first `pnpm audit --prod --audit-level=high` found high advisories in Next.js 14 and transitive packages, so `next` moved to 15.5 (async `cookies()` and `params` in pages, route handlers and the BFF) and root `pnpm.overrides` fix the transitive ones. The review then found that Next 15 renders the App Router with React 19 while the tests used React 18, so `react`, `react-dom` and their types moved to 19 (ADR 0020, amending ADR 0013).
- **`eslint-plugin-react-hooks` 5.x.** Version 7's recommended set adds React Compiler rules (30 findings, 25 errors) that would force restructuring fetch-on-mount code; 5.x gives the hook rules the plan asked for.
- **Smoke profile.** The smoke journey uses the demo-seeded Sofia profile, created for the browser run by `seedDemo`, and changes its XP, sessions and missions.
- **Axe helper.** Next 15 streams `<title>`, so the shared `expectNoAxeViolations` helper waits for the title before the `document-title` check.
- **Provider settings draft race.** After the merge, `Validate` on `develop` failed once in `provider-settings.test.tsx`: the first edit of a provider card was overwritten by the card's mount effect, which copied the saved configuration into the draft after the first paint. The card now resyncs the draft during render, only when the saved `baseUrl` or `model` changes, so the first edit is never lost. A regression test edits the card before its mount effects run: it fails on the old card and passes on the fix. The fix (`dada357`) is on the phase branch and was merged through a second pull request (#21, merge `66f7d74`) before the tag.

## Verification

Final acceptance run on the merge candidate (`09a4142`), on the shared OCI server with isolated databases:

| Gate                                                          | Result                                                                                                               |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Prettier (`format:check`), lint, TypeScript                   | Pass                                                                                                                 |
| `pnpm audit --prod --audit-level=high`                        | Pass (no high or critical; 7 moderate remain)                                                                        |
| API unit/HTTP                                                 | 758 passed                                                                                                           |
| AI core                                                       | 95 passed                                                                                                            |
| Shared                                                        | 22 passed                                                                                                            |
| Web unit/components/BFF                                       | 200 passed                                                                                                           |
| Total unit/HTTP/component                                     | 1075 passed                                                                                                          |
| Coverage per package (lines, branches, functions, statements) | See the coverage table below                                                                                         |
| PostgreSQL integration (`test:db`)                            | 160 passed                                                                                                           |
| Production build                                              | Pass                                                                                                                 |
| Playwright, five projects (with `smoke.spec.ts`)              | 121 passed, 4 skipped, 0 failed, 8.4 minutes                                                                         |
| Speech sidecar (ruff, pytest)                                 | Unchanged; runs in the `Speech sidecar` job                                                                          |
| GitHub CI run (Validate, Speech, Browser, CodeQL)             | Green on pull request #13 after one re-run, on pull request #21 and on `develop` at `66f7d74`                        |
| Branch protection (`gh api .../branches/develop/protection`)  | Applied on 2026-12-15: pull request, 5 required checks, no reviews, administrators exempt, no force push or deletion |
| Dependabot version updates                                    | First weekly run opened 7 pull requests (#14–#20)                                                                    |

Coverage on the merge candidate (measured, then threshold):

| Package            | Lines       | Branches    | Functions   | Statements  |
| ------------------ | ----------- | ----------- | ----------- | ----------- |
| `apps/api`         | 98.43% (98) | 84.02% (83) | 98.14% (97) | 98.43% (98) |
| `apps/web`         | 90.88% (90) | 87.00% (86) | 80.84% (80) | 90.88% (90) |
| `packages/shared`  | 100% (100)  | 100% (98)   | 100% (100)  | 100% (100)  |
| `packages/ai-core` | 98.97% (98) | 96.15% (96) | 94.73% (94) | 98.97% (98) |

Web coverage rose from 75.69% lines, 85.33% branches and 76.27% functions with the new component tests. The post-merge fix (`dada357`) was re-run on OCI: format, lint, typecheck and 201 web tests pass, and web coverage stays at 90.88% lines, 86.98% branches and 80.84% functions. The shared branch threshold keeps a two-point margin for defensive branches in future helpers.

Phase 11 reference: 923 unit/HTTP/component tests, 160 PostgreSQL tests, 116 Playwright passes in 5 projects.

Independent code review (`/code-review`, high effort, on the integrated branch): six findings, all fixed. One was important: Next 15 renders the App Router with React 19 while `apps/web` and its unit tests stayed on React 18. Five were minor: the Next.js upgrade had no ADR and ADR 0013 still said Next.js 14; a new high advisory can block unrelated pull requests through the required audit (documented in ADR 0020); the shared branch threshold at 100% left no margin; the smoke spec matched the profile by a loose `/Sofia/` pattern and did not warn that it mutates the seeded profile; and the coverage steps ran with `if: always()`, adding a misleading failure after an earlier one.

## Known limitations and technical debt

- Coverage thresholds are baselines. They protect against regressions but do not prove the quality of assertions.
- `test:db` and the Python sidecar have no coverage measurement.
- Branch protection does not require reviews and administrators can bypass it.
- No mutation, performance or load tests. Deployment checks belong to Phase 13.
- `pnpm audit` depends on the npm advisory database, so a new advisory can turn `Validate` red without a code change (ADR 0020).
- Seven moderate advisories remain below the audit threshold; Dependabot tracks them.
- The smoke spec mutates the demo-seeded Sofia profile in the browser database.
- Dependabot's first run left major upgrades open (NestJS 12 packages and Vitest 5); each needs its own review and is not part of this phase.
- Fixed after the phase: two of about 11 `Browser acceptance` runs failed because a click on a link or button did not navigate (`adult-progress`, `child-journey` and `voice` specs). It was a framework fault that real users could hit too, not a slow test, and hydration was not involved. Next 15 bundles a React build that can miss the signal that a pending navigation is ready, so the old page stays for ever ([react#36134](https://github.com/facebook/react/pull/36134), fixed in Next 16.3 and not in 15.5.31). In a stress run on OCI with fresh browser contexts, 36 of 564 navigations got stuck; correcting only that React branch in the built bundle gave 0 of 654. `NavigationWakeUp`, started by the `onRouterTransitionStart` hook in `instrumentation-client.ts`, was the first fix: it made React look again at a pending navigation, and in its final stress runs 0 of 3,277 got stuck (1,536 on the same journeys and 1,741 on public pages, login, logout, rewards, missions and AI settings), with no change in navigation time. A `loading.tsx` per nested segment also avoided the fault but delayed each page by about 280 ms, so it was discarded. The app later moved to Next.js 16.5, whose React build has the fix, and the component and its hook were removed: without them, 0 of 2,954 navigations got stuck in the same stress run ([ADR 0021](../architecture/adr/0021-nextjs-16-upgrade.md)).

## Readiness

Phase 12 is closed. It was merged into `develop` through pull request #13 (merge `0899a7a`) and the post-merge fix through pull request #21 (merge `66f7d74`). CI is green on `develop`, branch protection is applied, Dependabot is running and the tag is `v0.11-testing-quality`.
