# Phase 10 Guided Mission Contracts (backend)

Extends the [Phase 4 contracts](phase4-backend-contracts.md) and the
[Phase 7 gamification contracts](phase7-gamification-contracts.md). No Prisma migration.

## Mission catalogue

`packages/shared/src/missions.ts` is the single source of mission texts: `missionCatalog`
holds code, title, description, ages, XP, `icon`, `difficulty` (1–3), an English
`scenario` and `opening` (both accept `{avatar}`), three objectives (`key`, Spanish
`label`, English `hint`, English `avatarPrompt`), three English `reactions` and a Spanish
`tip`. `initialMissions` (seed rows) derives from it. `missionProgressSteps`,
`objectiveIndex(progress)` and `withAvatar(text, name)` live in shared as well.

| Mission (age, XP, difficulty)  | Objective 1                                                 | Objective 2                   | Objective 3                                |
| ------------------------------ | ----------------------------------------------------------- | ----------------------------- | ------------------------------------------ |
| Meet a New Friend (5–7, 25, 1) | hello/hi/hey                                                | my name is X / I'm X / I am X | preference + animal/food/space/games/sport |
| Animal Adventure (5–10, 30, 1) | approved animal                                             | animal + like/favourite       | animal different from the first            |
| Ice Cream Shop (8–12, 40, 2)   | ice cream/cone + want/can I have/would like/I'd like/please | vanilla/chocolate/strawberry  | thank you/thanks                           |
| Space Explorer (8–12, 50, 3)   | "What shines at night?": star/moon                          | "What colour is Mars?": red   | "How do astronauts travel?": rocket/fly    |

`apps/api/src/missions/mission-rules.ts` holds only the predicates, typed
`Record<MissionCode, [Pred, Pred, Pred]>`. Progress still moves one step per accepted
message (0 → 33 → 67 → 100) and only the server evaluates it.

## Routes

- `GET /child-profiles/:id/missions`: each item adds `icon`, `difficulty` and
  `objectives: { key, label, hint }[]`. Avatar prompts are not exposed. Rows without a
  catalogue definition are not listed.
- `POST /conversations/sessions` (guided): the opening turn is the catalogue `opening`
  with the session avatar's name, ending with the first objective prompt.
- `GET /conversations/sessions/:id/summary` → `SessionSummaryResponse`. Same ownership
  as the other session routes (unknown or another adult's session: `404 SESSION_NOT_FOUND`).
  Rebuilt from persisted rows, so it survives reloads and works for active, completed and
  abandoned sessions:
  - `practiceXp`: ledger events with reason `practice-turn`; `completionRewardXp`:
    `mission-completed` plus `free-talk-completed` (same as `EndSessionResponse`).
  - `practicedWords`: canonical vocabulary over the session's child turns, which only
    exist for accepted operations; unique, in order of first use.
  - `badgesEarned`: `ChildBadge` rows whose `source` is one of the session's `XpEvent`
    sources (runtime sources are operation IDs, unique per session). Seeded awards share
    the `demo` source, so they also need `awardedAt` inside the session window.
  - `mission`: `null` for free talk; otherwise code, title, icon, tip, `completed`
    (`missionProgress === 100`) and objectives with `met = index < objectiveIndex(progress)`.
  - Never returns free turn text.

## Provider context

`MissionEvaluationService.context()` returns `missionObjective`, `missionPrompt` and
`missionContext: { code, scenario, reaction? }`. `reaction` is present only when the
server's own evaluation advanced progress in that turn. `composeConversationPrompt`
adds the scenario as a data-only line and, with a reaction, a short acknowledgement
line. The Mock replies `${reaction ?? "Let's try again!"} ${missionPrompt}`; after the
final objective the prompt is "Great work! You completed the mission.". Free talk is
unchanged. Providers still never decide progress, XP or badges.

## Vocabulary and safety

The canonical vocabulary has 40 terms (Phase 4 list plus hey, friend, name, please,
thank you, thanks, cone, flavour, mars, astronaut). Plurals of star, planet, rocket,
astronaut, friend and cone, and the spelling flavor, count as the base term.

Children may say a first name; surnames and full names stay blocked and providers still
cannot ask for a name. See [safety policy](../safety.md#phase-10-first-names-in-guided-missions).
