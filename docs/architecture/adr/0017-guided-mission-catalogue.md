# ADR 0017 — Guided mission catalogue, deterministic predicates and rebuildable summary (Phase 10)

## Status

Accepted for Phase 10.

## Context

Through Phase 9 a guided mission was a thin engine: `mission-rules.ts` held both the
prompts and the predicates, the web client had no view of a mission's objectives, the Mock
replied with the same generic text in every mission, and the end of a session had no
persisted summary. A child could not see what a mission asked of them, and the summary
screen depended on client memory, so it was lost on reload. Phase 10 turns the four MVP
missions into a guided experience without changing the Phase 4 and Phase 7 rules that make
the server authoritative for progress, XP and badges.

## Decision

**One shared catalogue.** `packages/shared/src/missions.ts` exports `missionCatalog`, the
single source of truth for everything a child, a provider or the frontend can read about a
mission: code, title, description, ages, `estimatedXp`, `icon`, `difficulty` (1–3), an
English `scenario` and `opening` (both accept `{avatar}`), three objectives (`key`, Spanish
`label`, English `hint`, English `avatarPrompt`), three English `reactions` and a Spanish
`tip` for the «Recuerda» line. `initialMissions` (the seed rows) derives from it.
`missionProgressSteps`, `objectiveIndex(progress)`, `withAvatar(text, name)` and
`findMissionDefinition(code)` live beside it. The API and the web app import the catalogue
and keep no second copy of any text.

**Deterministic predicates stay in the API.** `apps/api/src/missions/mission-rules.ts` now
holds only `Record<MissionCode, [Pred, Pred, Pred]>`: pure functions over the accepted
child message and the accepted history. Progress still moves one step per accepted message
(0 → 33 → 67 → 100) and only `MissionEvaluationService` computes it. The predicates are
not shared, so a client or a provider can never claim progress it did not earn.

**Mission context in the provider request.** `ConversationRequest` gains an optional
`missionContext: { code, scenario, reaction? }`, trusted catalogue data produced by
`MissionEvaluationService.context()`. `reaction` is present only when the server's own
evaluation advanced progress in that turn. `composeConversationPrompt` adds the scenario as
a data-only line and, when a reaction exists, one short acknowledgement line. The Mock is
mission-aware and deterministic: it replies `${reaction ?? "Let's try again!"}
${missionPrompt}`, and after the last objective the prompt is "Great work! You completed
the mission.". Free talk and guided requests without `missionContext` are unchanged.
Providers still never decide progress, XP or badges (ADR 0007).

**`MissionResponse` extended.** `GET /child-profiles/:id/missions` adds `icon`,
`difficulty` and `objectives: { key, label, hint }[]`. Avatar prompts are not exposed, and
rows without a catalogue definition are not listed. The opening turn of a guided session is
the catalogue `opening` with the session avatar's name, ending with the first objective
prompt.

**Rebuildable summary.** `GET /conversations/sessions/:id/summary` returns
`SessionSummaryResponse`, computed by `SessionSummaryService` from data already stored:

- the XP ledger: `practice-turn` events as `practiceXp`; `mission-completed` and
  `free-talk-completed` as `completionRewardXp`, the same total as `EndSessionResponse`;
- canonical vocabulary over the session's child turns, which only exist for accepted
  operations (`practicedWords`);
- badge awards whose `source` matches one of the session's XP event sources; seeded demo
  awards share `source: "demo"`, so they are also filtered by the session's time window;
- `missionProgress` mapped to objectives with `met = index < objectiveIndex(progress)`.

It uses the same ownership boundary as the other session routes (unknown or another
adult's session: `404 SESSION_NOT_FOUND`), returns no free turn text and works for active,
completed and abandoned sessions, so it survives reloads. There is no Prisma migration.

**Vocabulary.** The canonical vocabulary grows from 30 to 40 terms (hey, friend, name,
please, thank you, thanks, cone, flavour, mars, astronaut), with plurals and the `flavor`
spelling, so mission answers also feed «Palabras practicadas».

## Alternatives considered

- **Keep texts in `mission-rules.ts` and duplicate them in the web app.** Rejected: a
  catalogue change would need edits in three packages and the copies could drift.
- **Share the predicates too.** Rejected: it would let the browser predict progress and
  blur the authority rule. Only texts are shared.
- **Persist the summary in a new table or on `ConversationSession`.** Rejected: every field
  is already derivable, a migration adds a second source of truth that could disagree with
  the ledger, and rebuilding keeps old sessions summarizable.
- **Let the provider decide objectives or write the reaction.** Rejected: it would couple
  progress to model output and break Mock/cloud parity. The reaction is catalogue text sent
  to the provider as data.
- **Build the summary on the client from the last message response.** Rejected: it is lost
  on reload and cannot include badges or the completion reward after a retry.
- **Adaptive, semantic objective detection.** Rejected for the MVP: deterministic phrase
  predicates are testable, explainable in a TFM and cost nothing.

## Consequences

- No schema or migration change. The seed keeps its mission rows because they derive from
  the catalogue, and changing a mission text is one edit in `packages/shared`.
- Objectives changed on purpose: Meet a New Friend now asks for a greeting, an introduction
  and a like (the previous third objective, saying goodbye, is gone), and Animal Adventure
  opens with the zoo-guide welcome instead of the bare prompt.
- Predicates are finite phrase lists. They accept natural variants (for example "would
  like", "please", "I am X") but can miss paraphrases and can accept loosely related
  answers. This is a documented demo limit, not adaptive assessment.
- The summary relies on `XpEvent.source` being unique per session (runtime sources are
  operation IDs). Badge matching for the shared `demo` provenance depends on the session
  time window.
- Every catalogue opening, prompt and reaction is tested against provider-output safety
  review for both avatars, so an unsafe text edit fails a test before it reaches a child.
- Contracts are documented in [Phase 10 mission contracts](../../api/phase10-mission-contracts.md).
