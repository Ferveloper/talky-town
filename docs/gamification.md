# Gamification

XP, levels, streaks, badges and missions reward practice, not correctness: a message with mistakes earns the same XP as a perfect one. The rules are deterministic and run only on the server. Decisions: [ADR 0007](architecture/adr/0007-authoritative-conversation-rewards.md) and [ADR 0012](architecture/adr/0012-gamification-levels-streaks-and-achievements.md). API fields: [Phase 7 contracts](api/phase7-gamification-contracts.md).

## XP

| Event                                                                      | XP                          | Reason in the ledger  |
| -------------------------------------------------------------------------- | --------------------------- | --------------------- |
| Accepted message with at least one Latin letter                            | 5                           | `practice-turn`       |
| Guided mission completed                                                   | 25, 30, 40 or 50 by mission | `mission-completed`   |
| Free conversation closed by the user after three or more practice messages | 10                          | `free-talk-completed` |

A message with only numbers or symbols, a message blocked by safety and a failed provider call earn nothing. Badges give no XP. Repeating a completed mission earns its reward again.

Example: completing Animal Adventure in three messages gives 5 + 5 + 5 + 30 = 45 XP.

Each reward is a row in `XpEvent`, the ledger. The totals stored in the profile and the session are caches that can be rebuilt from it.

## Levels

`level = floor(total XP / 50) + 1`, with no maximum. A child with 155 XP is at level 4.

This game level is different from `learningLevel` (`starter`, `explorer` or `hero`), the English proficiency chosen when the profile is created. `learningLevel` adapts the conversation, and XP never changes it.

## Streaks

The streak counts consecutive calendar days with practice, in the `Europe/Madrid` time zone. Practising today or yesterday keeps it alive; after a longer gap it is 0. It is calculated on every read, so it does not need a scheduled job.

## Badges

| Badge            | Code               | How to earn it                                                          |
| ---------------- | ------------------ | ----------------------------------------------------------------------- |
| First Talk       | `first-talk`       | First accepted practice message                                         |
| Brave Speaker    | `brave-speaker`    | Ten accepted practice messages, in any sessions                         |
| Animal Explorer  | `animal-explorer`  | Complete Animal Adventure                                               |
| Mission Complete | `mission-complete` | Complete any mission                                                    |
| 3 Day Streak     | `three-day-streak` | Practise on three consecutive days                                      |
| Kind Corrector   | `kind-corrector`   | Receive a real correction. It does not prove that the child applied it. |
| Mission Hero     | `mission-hero`     | Complete three missions; repetitions count                              |

A badge is granted once per child and is never removed, even if the streak ends later. The catalogue is in [`badge-catalog.ts`](../apps/api/src/gamification/badge-catalog.ts) and the criteria in [`badge-rules.ts`](../apps/api/src/gamification/badge-rules.ts).

## Mission progress

| Mission           | Age  | XP  | Objectives                                                      |
| ----------------- | ---- | --- | --------------------------------------------------------------- |
| Meet a New Friend | 5–7  | 25  | Greet; introduce yourself; say what you like                    |
| Animal Adventure  | 5–10 | 30  | Name an animal; say which one you like; name a different one    |
| Ice Cream Shop    | 8–12 | 40  | Order an ice cream; choose a flavour; say thank you             |
| Space Explorer    | 8–12 | 50  | What shines at night; the colour of Mars; how astronauts travel |

Each mission has three objectives in a fixed order, so the progress is 0, 33, 67 or 100. One message advances one objective at most. `MissionEvaluationService` applies word rules to the child's message ([`mission-rules.ts`](../apps/api/src/missions/mission-rules.ts)). They are finite lists: a valid answer outside them does not advance, and a loosely related one can. Free conversations have no mission progress.

## Vocabulary

Practised words come from what the child wrote, compared with a fixed list of 65 English terms and their plurals. The words suggested by the provider are not stored. Each word counts how often it was used and how often without a correction in the same message.

## Server authority

```mermaid
flowchart LR
    provider["AI provider"] -->|"reply and correction only"| conv["ConversationStoreService"]
    child["Accepted child message"] --> conv
    conv --> mission["MissionEvaluationService<br/>objective met?"]
    conv --> game["GamificationService<br/>XP, words, badges"]
    mission --> game
    game --> ledger[("XpEvent ledger<br/>ChildBadge<br/>VocabularyItem")]
    ledger --> read["Progress API<br/>level, streak, totals"]
    read --> ui["Web app<br/>only displays"]
```

- The provider contract has no reward fields, and the web app never calculates eligibility.
- Turn, progress, XP, words and badges are written in one transaction: all or nothing.
- IDs derived from the request make a repeated request return the same reward without adding it twice. The web app also remembers what it has already celebrated.
- The correction is the only provider output with an effect here: it can unlock Kind Corrector and it lowers the "used without correction" counter.

## Maintenance commands

| Command                               | Effect                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm gamification:catalog`           | Creates or updates the seven badge definitions, without demo data.                       |
| `pnpm gamification:reconcile`         | Shows missing badges and wrong cached totals. It changes nothing.                        |
| `pnpm gamification:reconcile --apply` | Repairs them. Add `--child-profile-id ID` to limit it to one child. It never creates XP. |
