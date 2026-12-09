# Phase 10 guided missions: implementation and acceptance

## Scope

Guided missions for the four MVP missions on branch `feat/phase-10-guided-missions`, cut from `develop` at `59dae9a` (Phase 9 closed). The phase makes missions self-explanatory for a child (objective, hint, checklist, celebration), moves every mission text into one shared catalogue, makes the Mock mission-aware and adds a session summary that is rebuilt from stored data. No Prisma schema or migration change, no new provider type, no change to XP amounts, badge criteria or level rules.

Decisions: [ADR 0017](../architecture/adr/0017-guided-mission-catalogue.md) (catalogue, predicates, summary) and [ADR 0018](../architecture/adr/0018-child-may-say-first-name.md) (a child may say a first name). Contracts: [Phase 10 mission contracts](../api/phase10-mission-contracts.md).

## Work packages

| WP  | Name                           | Result                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WP0 | Contracts                      | `packages/shared/src/missions.ts` catalogue (`missionCatalog`, `objectiveIndex`, `withAvatar`, `findMissionDefinition`, `initialMissions`, `missionProgressSteps`), `MissionResponse` with `icon`/`difficulty`/`objectives`, `SessionSummaryResponse`, optional `missionContext` in `ConversationRequest`, vocabulary from 30 to 40 terms. Seed rows derive from the catalogue. |
| WP1 | Rules, safety and conversation | `mission-rules.ts` reduced to typed predicates; `MissionEvaluationService` returns objective, prompt and `missionContext` (reaction only when the server advanced progress); guided sessions open with the catalogue opening; first names allowed in child input (ADR 0018); provider name/surname requests still blocked.                                                      |
| WP2 | Prompt and Mock                | `composeConversationPrompt` adds a data-only scenario line and, with a reaction, one acknowledgement line. The Mock replies with the reaction (or "Let's try again!") plus the next server prompt, and closes with "Great work! You completed the mission.". Every catalogue text is tested against provider-output review for Luna and Max.                                    |
| WP3 | Summary                        | `SessionSummaryService` and `GET /conversations/sessions/:id/summary`: practice XP and completion reward from the ledger, practiced words, badges of the session, objectives as met/pending, tip. Swagger documented and tested; no free turn text.                                                                                                                             |
| WP4 | Interface                      | `apps/web/components/missions/`: `MissionSelectorCard`, `RecommendedMission`, `MissionHeader`, `MissionCelebration`, `MissionSummary`. Home recommends one mission, `/missions` lists those for the child's age, the conversation shows the mission header, the summary screen reads the new BFF route. The old `MissionCard` is removed.                                       |
| WP5 | End-to-end                     | `apps/web/e2e/missions.spec.ts` (age 6 Meet a New Friend, age 8 three missions in a row, free-talk summary) and a stronger `child-journey.spec.ts`; axe checks and persisted-summary checks before and after reload.                                                                                                                                                            |

## Commits

| Commit    | Summary                                                                          |
| --------- | -------------------------------------------------------------------------------- |
| `d04640d` | feat(missions): add shared guided-mission catalogue and contracts (WP0)          |
| `9241e05` | feat(missions): drive guided missions from the shared catalogue (WP1)            |
| `963d141` | feat(ai-core): give prompts and the mock deterministic mission context (WP2)     |
| `c397992` | feat(conversations): add the rebuildable session summary route (WP3)             |
| `2ac003c` | feat(web): add guided-mission interface and persisted session summary (WP4)      |
| `2cdd7db` | merge: integrate backend rules, safety and summary (WP1-WP3) into the web branch |
| `b63d44d` | test(web): add guided-mission E2E and align summary checks (WP5)                 |

## Behavior

| Mission (age, XP, difficulty)  | Objective 1                                                         | Objective 2                                             | Objective 3                                                                     |
| ------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Meet a New Friend (5–7, 25, 1) | hello / hi / hey                                                    | my name is X / I'm X / I am X (not a state: "I'm fine") | like/love/favourite + animal(s), games, sport(s), food, space or a common hobby |
| Animal Adventure (5–10, 30, 1) | approved animal (32: pets, zoo and farm)                            | animal + like/favourite                                 | animal different from the first                                                 |
| Ice Cream Shop (8–12, 40, 2)   | ice cream/cone + want / can I have / would like / I'd like / please | vanilla / chocolate / strawberry                        | thank you / thanks                                                              |
| Space Explorer (8–12, 50, 3)   | star / moon                                                         | red                                                     | rocket / spaceship / space ship / spacecraft / shuttle / fly                    |

Progress still moves one step per accepted message (0, 33, 67, 100). The child sees the objective in Spanish with an English hint, in the header and in the summary. A completed mission celebrates once per session (`celebrateOnce`), and the «+N XP» shown equals `completionRewardXp` of the summary (checked in the E2E). The summary screen shows practice XP and the mission bonus separately, objectives, new badges of that session, practiced words, the Spanish «Recuerda» tip and the actions «Otra misión», «Volver al inicio» and «Ver mi progreso». Free talk has no objectives, tip or mission bonus.

## Decisions and deviations

- **Introductions.** The predicate accepts `my name is <word>` and `I'm/I am <word>`, with `I'm` normalized to `i m`. After `I'm/I am`, a reviewed list of states, intensifiers, numbers and gerunds (`apps/api/src/safety/introduction-words.ts`) is excluded, so "I'm fine" or "I am happy" do not complete the objective. Safety screening uses the same lists.
- **Likes.** The third Meet a New Friend objective accepts the answers its own prompt suggests ("I like animals", "I like games", "I like sports") plus a few common hobbies, with like, love or favourite.
- **Summary reward.** `completionRewardXp` adds `mission-completed` and `free-talk-completed` ledger events, the same total as `EndSessionResponse`, so free talk shows «Extra por terminar» and missions «Extra de misión».
- **Badges of the session.** A badge is listed when its `source` matches one of the session's XP event sources (operation IDs, unique per session). Seeded demo awards all share `source: "demo"`, so those are also filtered by the session's `startedAt`–`endedAt` window (open-ended while active).
- **Animal Adventure opening changes.** The first turn is now the catalogue opening ("Welcome to the zoo! I'm {avatar}, your zoo guide. Name an animal.") instead of the bare prompt. Meet a New Friend changed its objectives: greeting, introduction, like (the previous third objective, saying goodbye, was removed).
- **Progress bar name.** Chromium does not use the label of a `<progress>` for its accessible name, so the mission progress bar carries its own `aria-label` («Progreso de la misión»); the E2E finds it with `getByRole("progressbar", { name })`.
- **Mission specs use `./speech-test`.** The new Playwright spec imports `test` from the `./speech-test` fixture, like the other child journeys, so native speech is faked and the text flow stays deterministic.
- **E2E needs the seeded database.** Mission rows (code, ages, XP) are created by the seed (derived from the catalogue), and the mission journeys depend on them, so the isolated `_e2e` database must be seeded before the run. Profiles themselves are still created per test.
- **Mission list is age-filtered.** `/missions` shows the missions whose age range contains the child's age (2 at age 6, 3 at age 8), not always the four. The «Completada» mark comes from `progress.completedMissionCodes`.
- **First-name policy.** ADR 0018 amends ADR 0011: a first name after "My name is", "My real name is", "Me llamo", "Mi nombre es", "I'm" or "I am" no longer flags child input; surnames, full names (an introduction followed by two name-like words), school, address, birthday and contact data stay blocked; providers still cannot ask for a name, and provider output and aliases still cannot introduce anyone but the session avatar. A first name is stored in the turns and reaches a cloud provider. `AGENTS.md` and `docs/product-scope.md` record the exception.
- **Vocabulary.** Ten mission words were added on purpose (40 canonical terms), with plurals and the `flavor` spelling. A summary can list "name" as a practiced word.
- **Not done on purpose.** No adaptive assessment, no provider-written reaction, no new table for the summary, no change to XP values.

## Verification

Figures below come from the implementing sessions and are **provisional** until the final acceptance run on the merge candidate.

| Gate                                            | Result (provisional)                                        |
| ----------------------------------------------- | ----------------------------------------------------------- |
| Frozen installation, Prettier, lint, TypeScript | TBD                                                         |
| Prisma validation / existing migrations         | TBD (no schema change expected)                             |
| API unit/HTTP                                   | 566 passed (provisional)                                    |
| AI core                                         | 48 passed (provisional)                                     |
| Shared                                          | 22 passed (provisional)                                     |
| Web unit/components/BFF                         | about 145 passed (provisional); final count TBD             |
| Total unit/HTTP/component                       | TBD                                                         |
| PostgreSQL integration (`test:db`)              | 155/155 (provisional)                                       |
| Production build                                | TBD                                                         |
| Playwright, five projects                       | 111 passed, 4 skipped, 7.4 minutes (provisional); final TBD |

Test additions by area: shared catalogue invariants (`missions.test.ts`); mission predicates, off-topic answers, name policy and catalogue-wide provider-output review (`missions.spec.ts`, `safety.spec.ts`); mission-aware Mock replies per mission and prompt lines (`mock-ai-provider.test.ts`, `conversation-prompt.test.ts`); summary breakdown, session-only badges, abandoned sessions, free talk and 404 for another adult (`session-summary.e2e-spec.ts`, `session-summary.database-spec.ts`); Swagger contracts; component and BFF tests (`apps/web/test/missions.test.tsx`, `bff.test.ts`); browser journeys (`missions.spec.ts`, `child-journey.spec.ts`).

Independent code review: TBD.

Browser check by the project owner (home recommendation, `/missions`, header, celebration, summary on desktop and 360 px): TBD.

## Known limitations and technical debt

- Predicates and the full-name rule are finite word lists: loosely related answers can advance a mission, a surname after a comma or in "I'm Leo García and…" is not detected, and an unusual two-word sentence after "I'm" can be redirected as a false positive.
- A first name is stored and may be sent to a cloud provider (ADR 0018).
- The summary depends on `XpEvent.source` uniqueness per session and, for seeded awards, on the session time window.

## Readiness

TBD after the final acceptance run, the independent review and the browser check above.
