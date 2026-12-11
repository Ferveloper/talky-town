# Phase 11 adult panel and progress: implementation and acceptance

## Scope

Adult panel and progress on branch `feat/phase-11-adult-progress`, cut from `develop` at `8b22409` (Phase 10 closed). The phase lets the adult understand what the child practised: a weekly summary, aggregated frequent-error patterns, latest badges, recent activity, a paginated session list and a session view whose conversation loads only on demand. The Mock now corrects the common mistakes the patterns need and the demo seed gives Sofia corrected turns. No Prisma schema or migration change, no new provider type, no change to XP amounts, badge criteria or level rules.

Decisions: [ADR 0019](../architecture/adr/0019-adult-learning-report.md) (derived report, natural Madrid week, no weekly goal, error patterns, screening, conversation on demand). Contracts: [Phase 11 adult progress contracts](../api/phase11-adult-progress-contracts.md).

## Work packages

| WP  | Name                 | Result                                                                                                                                                                                                                                                               |
| --- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WP0 | Contracts            | ADR 0019, the Phase 11 contracts document, `LearningReportResponse`, `SessionListResponse` and `SessionListItem` in `packages/shared`, Swagger schemas `ApiLearningReport` and `ApiSessionList`.                                                                     |
| WP1 | Learning report API  | `GET /child-profiles/:id/learning-report` with the Monday–Sunday Europe/Madrid week, practice days, sessions, XP, missions, new words, latest badges and `correctionPattern()` aggregation over the last 30 days. Fragments screened by `SafetyService` per context. |
| WP2 | Session list API     | `GET /child-profiles/:id/sessions` with cursor pagination (`startedAt` desc, `id` desc), `INVALID_CURSOR` and `PROFILE_NOT_FOUND` handling and no turn text.                                                                                                         |
| WP3 | Mock and seed        | The Mock corrects «I likes → I like», «I has → I have», «a + vowel word → an» and «he/she/it like → likes»; the demo seed gives Sofia corrected turns in the current and previous week.                                                                              |
| WP4 | Panel and components | `ProgressStatCards`, `WeeklySummary`, `MissionsProgress`, `PracticedWords`, `FrequentErrors`, `LatestBadges` and `RecentActivity` in `apps/web/components/parent/`; `/adult` loads progress in parallel and links «Seguridad y privacidad»; BFF routes.              |
| WP5 | Sessions and view    | `/adult/profiles/[profileId]/sessions` (paginated, «Cargar más») and `/adult/profiles/[profileId]/sessions/[sessionId]` (summary and collapsed conversation behind «Ver conversación» and the `SAFETY_REVIEW_REQUIRED` guard).                                       |
| WP6 | End-to-end and docs  | `apps/web/e2e/adult-progress.spec.ts`, axe checks and updated `docs/ux-flow.md`, `docs/product-scope.md`, `docs/safety.md`, `docs/design/design-system.md`, `docs/development/project-structure.md` and `README.md`.                                                 |

## Commits

| Commit    | Summary                                                                         |
| --------- | ------------------------------------------------------------------------------- |
| `57ea892` | feat(progress): add adult learning report and session list contracts (WP0)      |
| `cd00ae2` | feat(progress): add weekly learning report endpoint (WP1)                       |
| `302c56d` | feat(progress): add paginated session history endpoint (WP2)                    |
| `7f81cf7` | feat(ai-core): extend deterministic mock corrections (WP3)                      |
| `2ae3ab3` | feat(seed): add recent corrected sessions for sofia (WP3)                       |
| `e19bc13` | fix(progress): keep contractions and original casing in error patterns (review) |
| `90d71e2` | fix(ai-core): narrow mock likes and an corrections (review)                     |
| `ff961e9` | fix(seed): keep the monday demo session before the seed clock (review)          |
| `bdc5902` | perf(progress): load only week sessions for the learning report (review)        |
| `9786114` | feat(web): proxy learning report and session list through the bff (WP4)         |
| `d53317b` | feat(parent): rebuild the adult profile as a weekly learning dashboard (WP4)    |
| `85ecb9e` | feat(parent): add adult session list and session detail pages (WP5)             |
| `f608298` | test(web): cover the adult progress journey end to end (WP5)                    |
| `338bfc0` | style(parent): center stat icons and widen the level bar (WP4)                  |
| `8dd1a0a` | fix(parent): count only age-eligible missions in mission progress (review)      |
| `974e016` | fix(parent): label the child's turns with the profile alias (review)            |
| `09c3d40` | test(web): make the adult progress spec independent of the clock (review)       |
| `e0f7b62` | fix(parent): polish adult progress copy and seed vocabulary (browser check)     |

## Behavior

| Area            | Behavior                                                                                                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Week            | Natural Monday–Sunday week in Europe/Madrid (`from` inclusive, `to` exclusive). `weekStart` must be a Monday not after the current week (`400 INVALID_WEEK_START`). Previous/next navigation; no next on the current week. |
| Weekly summary  | Seven practice dots with text, sessions started, sessions completed, XP, missions completed and up to 20 new words. No weekly goal, target or comparison.                                                                  |
| Frequent errors | Up to 3 patterns from the last 30 days, independent of the week, ordered by count then recency, with the latest explanation. Fragments of at most four words; never the full sentence; unsafe fragments omitted.           |
| Latest badges   | The 3 most recent badges with title and date.                                                                                                                                                                              |
| Recent activity | Latest sessions with relative dates in Madrid and a link to the adult session view.                                                                                                                                        |
| Session list    | 20 per page by default (1–100), cursor pagination, «Cargar más», no turn text.                                                                                                                                             |
| Session view    | Educational summary first; conversation hidden until «Ver conversación»; unsafe history returns `409 SAFETY_REVIEW_REQUIRED` and is not shown.                                                                             |

## Decisions and deviations

- **No weekly goal.** The mockup (`.design/docs/design/stitch/screens/11-parent-dashboard.png`) shows «Objetivo semanal 3 de 5». It was dropped on purpose, by product decision, so the panel never pressures a child; the weekly card only describes what happened.
- **Natural week, not rolling.** A Monday–Sunday week in Europe/Madrid is easier to relate to a school week and supports stable navigation; it has 167 or 169 hours around daylight-saving changes.
- **Patterns, not sentences.** The report returns the differing word span («likes → like ×3») and the latest explanation. Showing corrected sentences was rejected because they expose free child speech.
- **Screening per fragment.** `from` is screened as child input, `to` and `explanation` as provider output. An unsafe pattern is omitted and screening never blocks the report.
- **Conversation on demand.** The adult opens the existing turns route only when they press «Ver conversación», so the existing historical guard applies unchanged. A first name from ADR 0018 can appear there.
- **Mock corrections.** The Mock gained four deterministic correction rules so the demo and the E2E show patterns without a real provider.
- **Not done on purpose.** No weekly goal, no charts beyond the weekly dots, no export, no notifications, no snapshot table or cache, no change to XP values.

## Verification

Final acceptance run on the merge candidate (`e0f7b62`, linear history on `develop` at `8b22409`), on the shared OCI server with isolated databases:

| Gate                               | Result                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Prettier, lint, TypeScript         | Pass                                                                                                     |
| Dependencies / Prisma              | No `package.json`, lockfile, schema or migration change; existing migrations applied to fresh databases  |
| API unit/HTTP                      | 654 passed                                                                                               |
| AI core                            | 80 passed                                                                                                |
| Shared                             | 22 passed                                                                                                |
| Web unit/components/BFF            | 167 passed                                                                                               |
| Total unit/HTTP/component          | 923 passed                                                                                               |
| PostgreSQL integration (`test:db`) | 160 passed                                                                                               |
| Production build                   | Pass                                                                                                     |
| Playwright, five projects          | 116 passed, 4 skipped, 0 failed, 8.1 minutes (desktop, tablet, tablet-landscape, mobile 390, mobile 360) |

Test additions by area: week boundaries, `correctionPattern()`, aggregation order, response-boundary screening and error codes of the report and session list (API unit/HTTP and PostgreSQL); Mock correction rules (`mock-ai-provider.test.ts`); component and BFF tests for the new parent components and routes; browser journey `apps/web/e2e/adult-progress.spec.ts` (panel, week navigation, session list, collapsed conversation) with axe checks.

Independent code review (`/code-review`, extra-high effort, on the integrated branch): ten findings, all fixed. Two were important: error patterns split contractions at the apostrophe, so a word such as «don't» was cut in two, and the Mock's «he/she/it like» rule corrected questions such as «Does it like fish?». Eight were minor: the Mock's «a → an» rule fired on Spanish words and the letter «a»; patterns were lower-cased, so the pronoun showed as «i»; «N de M misiones» counted codes outside the child's age catalogue; an E2E check that no turns request happens before «Ver conversación» was vacuous; E2E week assertions could fail across Madrid midnight; the seed could write future timestamps when run on Monday between 00:00 and 00:04; the weekly report loaded every session of the profile; and the transcript labelled every child as «Niño» instead of the profile alias.

Browser check on the OCI development stack with the Mock provider (built-in browser, desktop viewport and a 375 px mobile viewport): demo sign-in, `/adult`, Sofia's current and previous week, «Área de mejora» («has → have ×2», «likes → like ×2», «a → an ×1»), latest badges, recent activity, the session list and a session view. The turns request starts only after «Ver conversación», and the child's turns carry the alias and their corrections. A new profile typed «I likes cats», «Does it like fish?», «Voy a escuchar music» and «I see a owl»: only the first and the last were corrected, and the panel showed «likes → like» and «a → an». An unknown profile id returns 404 on the profile, progress and learning-report calls and shows the retry screen; access by another adult is covered by the API tests. No horizontal overflow at 375 px. The only console error was a deliberate scripted POST without the app origin, rejected with `403 ORIGIN_REJECTED`. The check found four copy and seed issues, fixed in `e0f7b62`: a duplicated date for sessions older than 30 days, «1 días» in the `/adult` table, «patrones que se repiten» shown for single corrections, and «fish» missing from Sofia's seeded vocabulary.

## Known limitations and technical debt

- Patterns depend on the quality of stored corrections; a real provider may correct less consistently than the Mock.
- Fragments that fail screening disappear silently, so a pattern count can be lower than the corrections the child received.
- Each report request runs several bounded aggregate queries; a read projection would need its own ADR (ADR 0019).
- `correctionPattern()` discards spans longer than four words, so large rewrites do not produce a pattern.
- The shared demo adult offers no privacy isolation between visitors.

## Readiness

Ready for review and merge into `develop`: every gate above passes, all review findings and browser-check issues are fixed, and the docs and ADR 0019 match the shipped behavior. Tag after merge: `v0.10-adult-progress`.
