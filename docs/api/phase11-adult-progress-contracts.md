# Phase 11 Adult Progress Contracts (backend)

Extends the [Phase 7 gamification contracts](phase7-gamification-contracts.md) and the
[Phase 10 mission contracts](phase10-mission-contracts.md). No Prisma migration. Decision
record: [ADR 0019](../architecture/adr/0019-adult-learning-report.md).

Both routes require the demo adult's bearer token. A profile that does not exist or
belongs to another adult returns `404 PROFILE_NOT_FOUND`. Types live in
`packages/shared/src/api-contracts.ts`; Swagger schemas are `ApiLearningReport` and
`ApiSessionList`.

## `GET /child-profiles/:id/learning-report?weekStart=YYYY-MM-DD`

`weekStart` is optional. It must be a valid Monday that is not after the current week;
otherwise `400 INVALID_WEEK_START`. Without it the current week is used.

`LearningReportResponse`:

- `week`
  - `weekStart`, `previousWeekStart`, `nextWeekStart` (null for the current week):
    calendar dates of Mondays.
  - `from` (inclusive) and `to` (exclusive): ISO instants of Monday 00:00 and the next
    Monday 00:00 in Europe/Madrid. `timezone` is always `"Europe/Madrid"`.
  - `practiceDays`: seven booleans, Monday to Sunday. A day counts when it has an accepted
    practice event, the same rule as the streak.
  - `sessions`: sessions started in the week. `completedSessions`: sessions completed
    (`endedAt`) in the week. `xp`: sum of `XpEvent.amount` in the week.
  - `missionsCompleted`: guided sessions completed in the week with progress 100; repeats
    count, as for Mission Hero.
  - `newWords`: up to 20 vocabulary terms first seen in the week, alphabetical.
    `newWordCount` is the full count.
- `frequentErrors`: up to 3 `{ from, to, count, explanation?, lastSeenAt }` patterns from
  the last 30 days up to now, independent of `weekStart`. Ordered by `count` desc, then
  `lastSeenAt` desc; `explanation` is the most recent one. Patterns are grouped
  case-insensitively and shown as written in the most recent correction. Fragments only, never the full
  sentence; unsafe fragments are omitted at the response boundary.
- `latestBadges`: up to 3 `{ code, title, awardedAt }`, most recent first.

### Correction patterns

`correctionPattern(original, corrected)` (`apps/api/src/progress/correction-pattern.ts`)
splits both texts on whitespace and trims punctuation at the edges of each word. Inner
apostrophes stay, so contractions are whole words ("don't → doesn't"). Words are compared
in lower case with typographic apostrophes folded, and fragments are returned as written.
It removes the common prefix and suffix and returns the differing span. Plurals are not
folded, so "cat → cats" stays a visible pattern.
If one side is empty it widens by one neighbouring word on both sides ("I like cat" →
"like cat / like a cat"). If no word differs, or either side is longer than four words,
it returns null and the correction is discarded. Two distant fixes in one sentence
therefore usually produce no pattern.
Only child turns whose correction passes `genuineCorrection()` are used. The 30-day
window has no upper bound because turn timestamps can sit a few milliseconds after the
clock. Patterns are screened before the top three are taken, so an unsafe pattern does
not hide a safe fourth one.

## `GET /child-profiles/:id/sessions?cursor&limit`

`SessionListResponse { items: SessionListItem[], nextCursor: string | null }`, ordered by
`startedAt` desc with `id` desc as tie-break. `limit` is 1–100 (default 20). `cursor` is
the id of the last session of the previous page; an unknown cursor or one from another
profile returns `400 INVALID_CURSOR`.

`SessionListItem`: `id`, `mode`, `missionCode`, `status`, `missionProgress`, `xpEarned`,
`startedAt`, `endedAt`. No turn text: the adult opens a conversation through
`GET /conversations/sessions/:id/turns`.
