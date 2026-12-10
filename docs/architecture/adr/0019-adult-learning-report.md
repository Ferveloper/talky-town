# ADR 0019 — Adult learning report (Phase 11)

## Status

Proposed (draft) for Phase 11. Product decisions of the project owner on 2026-12-10.
Extends [ADR 0004](0004-derived-learning-progress.md) and
[ADR 0012](0012-gamification-levels-streaks-and-achievements.md).

## Context

The adult dashboard shows totals (XP, level, streak, badges, vocabulary) but does not
explain what the child practised in a given week or which mistakes keep coming back.
Corrections are already stored on accepted child turns, sessions keep their status and
mission progress, and the XP ledger, badge awards and vocabulary items carry timestamps.
The adult must understand progress without reading every conversation, and the report
must not turn child speech into a new disclosure surface.

## Decision

1. **Derived report, no new tables.** `GET /child-profiles/:id/learning-report` is built on
   each request from `ConversationSession`, `ConversationTurn`, `XpEvent`, `ChildBadge` and
   `VocabularyItem`, in one RepeatableRead transaction like the progress endpoint. There
   is no report table, projection, cache or migration.
2. **Natural week in Europe/Madrid.** A week runs from Monday 00:00 to the next Monday
   00:00 in `PRACTICE_TIMEZONE`, so it has 167 or 169 hours around daylight-saving
   changes. `weekStart` is a calendar date; without it the server uses the current week
   from `ApplicationClock`. Future weeks and non-Monday dates are rejected with
   `400 INVALID_WEEK_START`. Previous weeks are navigable; `nextWeekStart` is null for
   the current week. Practice days use the same accepted-practice rule as the streak.
3. **No weekly goal.** The report describes what happened; it sets no target, score or
   comparison that could pressure the child.
4. **Error patterns, not sentences.** Frequent errors come from the last 30 days of child
   turns with a genuine correction (`genuineCorrection()`). A pure function reduces each
   correction to the differing word span (for example "likes → like"), discards spans
   longer than four words and aggregates by normalized pattern (top 3 by count, then
   recency). The full original or corrected sentence is never returned.
5. **Screening at the response boundary.** Every fragment is screened by `SafetyService`
   before it leaves the server: `from` as child input, `to` and `explanation` as provider
   output. An unsafe pattern, or only its unsafe explanation, is omitted; screening never
   blocks the rest of the report.
6. **Conversation on demand.** The report and the paginated session list
   (`GET /child-profiles/:id/sessions`) return metadata only. Turn text is available only
   when the adult opens a session through the existing turns route and its safety guards.

## Alternatives considered

- **Weekly snapshot table.** Rejected: duplicates ledger data, can drift and needs refresh
  and rebuild rules (ADR 0004).
- **Rolling 7-day window.** Rejected: harder for adults to relate to a school week and
  does not support stable navigation to previous weeks.
- **Weekly goal (minutes or sessions).** Rejected by the product owner for this phase.
- **Show the corrected sentences.** Rejected: exposes free child speech, which may contain
  a first name or other content, in an always-visible summary.
- **Embed the transcript in the report.** Rejected: the adult opens a conversation only
  when they want to.

## Consequences

- Each report request runs several bounded aggregate queries; if cost becomes a problem a
  read projection needs its own ADR first.
- The error patterns depend on the quality of stored corrections. The Mock and the demo
  seed are extended so that the demo shows patterns without a real provider.
- Fragments that fail screening disappear silently from the report, so a count may be lower
  than the number of corrections the child received.
- See the [Phase 11 contracts](../../api/phase11-adult-progress-contracts.md).
