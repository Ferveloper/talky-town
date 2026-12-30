# Phase history

TalkyTown was built in phases, each one closed with a pull request to `develop`, a tag and written evidence. This page was moved out of the README in Phase 14; it says what each phase added and where the proof is. For the current state of the project read the [README](../../README.md) and the [architecture](../architecture.md).

| Phase | Result                                       | Tag                              | Evidence                                                                                                  |
| ----- | -------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 2     | Monorepo, web and API shells, PostgreSQL, CI | `v0.1-setup`                     | [Checklist](phase2-setup-checklist.md)                                                                    |
| 3     | Domain model and demo data                   | `v0.2-domain-model`              | [Checklist](phase3-domain-model-checklist.md)                                                             |
| 4     | Functional backend with the Mock             | `v0.3-backend`                   | [Checklist](phase4-functional-backend-checklist.md)                                                       |
| 5     | Cloud and local AI providers                 | `v0.4-ai-providers`              | [Checklist](phase5-real-providers-checklist.md), [live run](../setup/phase5-real-provider-walkthrough.md) |
| 6     | Child safety policy                          | `v0.5-child-safety`              | [Checklist](phase6-child-safety-checklist.md)                                                             |
| 7     | Levels, streaks and badges                   | `v0.6-gamification`              | [Checklist](phase7-gamification-checklist.md), [report](phase7-implementation-report.md)                  |
| 8     | Functional child and adult web app           | `v0.7-functional-child-frontend` | [Report](phase8-implementation-report.md), [images](evidence/phase8/README.md)                            |
| 9     | Browser voice and server avatar voices       | `v0.8-voice-mvp`                 | [Report](phase9-implementation-report.md)                                                                 |
| 10    | Guided missions                              | `v0.9-guided-missions`           | [Report](phase10-implementation-report.md)                                                                |
| 11    | Adult panel and learning report              | `v0.10-adult-progress`           | [Report](phase11-implementation-report.md)                                                                |
| 12    | Tests and quality gates                      | `v0.11-testing-quality`          | [Report](phase12-implementation-report.md)                                                                |
| 13    | Public demo                                  | `v0.12-deployment`               | [Report](phase13-implementation-report.md)                                                                |

Phase 1 was product definition: [product scope](../product-scope.md) and [UX flow](../ux-flow.md). Phase 14 is the documentation of the Master's Final Project. It started with the move to Node.js 24, Vitest 5, NestJS 12 and Prisma 7 ([ADR 0025](../architecture/adr/0025-node-24-vitest-5-nestjs-12-prisma-7.md)), and it recorded a new demo video, with narration, subtitles and music, and the current README screenshots on that version.

## Phase 2: technical setup

pnpm workspaces and Turborepo, the first Next.js and NestJS applications, Docker Compose for PostgreSQL, Prisma, `.env.example` and the CI workflow. `.env` files created in this phase used port 5432; they must use the port of the current `.env.example` (15432) to reach the Compose database. No reset or volume deletion is needed.

## Phase 3: domain model

The entities, constraints and demo history that later phases use: [domain model](../architecture/domain-model.md).

The demo data holds two fictional profiles, Sofia (age 9, 155 XP) and Leo (age 6, 35 XP), the avatars Luna and Max, four missions and seven badge definitions, plus six sessions, 36 turns, 21 XP events, eight badge awards and eight vocabulary items. The practice dates are fixed in May 2026, except two sessions added in Phase 11.

## Phase 4: functional backend

- Demo authentication with an explicit secret, and ownership checks per adult.
- Profiles with `learningLevel` (English proficiency) and a selected avatar.
- Missions by age, sessions, text or transcribed-voice messages and Mock replies.
- Repeatable requests by `requestId`, atomic rewards in the XP ledger, vocabulary and basic badges.
- Mission progress in three deterministic steps.

See the [backend contracts](../api/phase4-backend-contracts.md) and the [Swagger walkthrough](../setup/phase4-demo-walkthrough.md).

## Phase 5: real AI providers

- One OpenAI-compatible adapter for cloud and local servers, with strict JSON validation and a safe HTTP transport.
- The adult selects the provider; the database stores URL and model, and the environment stores the keys.
- Provider and model pinned per session, and the URL protected while sessions are active.
- Controlled errors, never replaced by the Mock. Deterministic offline tests.

The manual acceptance with a real local model passed on 2026-10-09. See [AI providers](../ai-providers.md) and the [provider contracts](../api/phase5-provider-contracts.md).

## Phase 6: child safety

Contextual rules in English and Spanish, support messages in Spanish when a child reports distress, blocked turns that store no text and earn nothing, and a review of old content before it is returned. See the [safety policy](../safety.md), which also explains how to recover an unsafe historical alias.

## Phase 7: gamification

Numeric levels derived from XP, streaks by Madrid calendar days, seven event-based badges and a reward for completing free conversations. Badge definitions can be installed without demo data (`pnpm gamification:catalog`) and old records can be checked or repaired (`pnpm gamification:reconcile`, with `--apply` to write). See [gamification](../gamification.md) and the [walkthrough](../setup/phase7-gamification-walkthrough.md).

## Phase 8: functional web app

- Spanish interface: demo login, profiles, missions, text conversation, summary, rewards and adult views.
- A same-origin BFF with an `HttpOnly` cookie.
- Safe retries, history restored after a reload and celebrations shown only once.
- Saving, activating and testing a provider are separate actions. Login keeps the active provider and never switches to the Mock.
- Local fonts and avatar images, responsive and keyboard-accessible screens, reduced motion.

The demo adult is shared, holds fictional profiles and gives no privacy between visitors. See the [walkthrough](../setup/phase8-frontend-walkthrough.md), which includes how to run the browser tests on an isolated database, [ADR 0013](../architecture/adr/0013-frontend-bff-and-demo-session.md) and [ADR 0014](../architecture/adr/0014-frontend-replay-and-celebrations.md).

## Phase 9: voice

**Level 1, browser voice.** The child presses the microphone, reviews and edits the text and confirms it. Only on-device recognition is used by default, and it needs an installed language pack. An adult can choose the browser's own service in **Adultos** after reading that audio may leave the device; this choice lives in memory, is lost on reload or logout, and is not verified legal parental consent. Typing always works. No audio is stored. Unconfirmed text stays in memory; confirmed text is a normal message, and a pending one is kept in `sessionStorage` for 15 minutes at most. Voice gives no extra XP. See the [voice walkthrough](../setup/phase9-voice-walkthrough.md) and [ADR 0015](../architecture/adr/0015-essential-browser-voice.md).

**Level 2, server voices.** An optional Python service (`apps/speech`) reads stored avatar replies with Kokoro (local CPU, the automatic choice), Pocket TTS (local CPU, weights that require accepting a licence) or, only if an adult chooses it, the online voices of Microsoft Edge through the unofficial `edge-tts` library. The browser sends only identifiers and audio is never stored. A failure falls back to the browser's local voices and then to text, never to the cloud. Setup: `pnpm speech:models` and `pnpm speech:dev`. See [enhanced voices](../setup/phase9-enhanced-voices.md) and [ADR 0016](../architecture/adr/0016-server-avatar-voices.md).

## Phase 10: guided missions

Meet a New Friend, Animal Adventure, Ice Cream Shop and Space Explorer guide the child step by step. One shared catalogue (`packages/shared/src/missions.ts`) holds all their texts, and the API evaluates three objectives per mission. The child home recommends the next mission and `/missions` lists those for the child's age. The conversation shows the current objective, a hint in English and a checklist. The summary is rebuilt from stored data (`GET /conversations/sessions/:id/summary`), so it survives a reload.

A child may say their first name ("My name is Leo"). Surnames, full names, school, address and other sensitive data stay blocked, and the avatar never asks for a name.

No database migration. See the [mission contracts](../api/phase10-mission-contracts.md), [ADR 0017](../architecture/adr/0017-guided-mission-catalogue.md) and [ADR 0018](../architecture/adr/0018-child-may-say-first-name.md).

## Phase 11: adult panel

The adult sees a Monday-to-Sunday summary in Madrid time (with no weekly goal), practised words, missions, latest badges, recent activity and «Área de mejora», which groups the corrections of the last 30 days. Sessions are listed with «Cargar más», and the conversation loads only when the adult presses «Ver conversación». The Mock corrects common mistakes («I likes → I like») so that the demo shows patterns without API keys.

Sofia received two free conversations with corrections ("I likes", "I has", "a apple"). They are dated on Wednesday of the previous week and in the current week, relative to the day of the seed, so running the seed on another day moves them.

No database migration. See the [contracts](../api/phase11-adult-progress-contracts.md) and [ADR 0019](../architecture/adr/0019-adult-learning-report.md).

## Phase 12: testing and quality

Coverage with thresholds per package (`pnpm test:coverage`), tests for DTO validation, badge thresholds, AI responses, provider failures and web screens, and a short browser journey (login, profile, mission, message, XP). ESLint gained the `react-hooks` and `jsx-a11y` rules for the web app. CI runs lint, formatting, types, coverage, `pnpm audit`, PostgreSQL tests, build, the speech service and the browser suite, and publishes the `coverage-report` and `playwright-report` artifacts. CodeQL and Dependabot are enabled, and `develop` requires a pull request with green checks.

To pass the dependency audit the web app moved to Next.js 15 and React 19, and after the phase to Next.js 16 with Turbopack, which fixes a React fault that could leave a click without navigation ([ADR 0021](../architecture/adr/0021-nextjs-16-upgrade.md)). See the [testing strategy](testing-strategy.md) and [ADR 0020](../architecture/adr/0020-quality-gates.md).

## Phase 13: public demo

The project is deployed at <https://vnic-devenger.taild97742.ts.net> with Docker Compose on one server, behind Tailscale Funnel. It runs only the Mock provider and the Kokoro voice. The login asks for an e-mail and a password; without them only the landing page, the login and the safety guide are visible. Login attempts are limited to five per minute and client.

The first README screenshots were captured with `pnpm e2e:capture` on a throwaway copy of the stack, at 1280×800 and 390×844, with fictional aliases. `pnpm e2e:demo` checks a deployed demo from outside. See the [deployment guide](../deployment.md), the [stack README](../../deploy/demo/README.md), [ADR 0022](../architecture/adr/0022-demo-credentials-rate-limiting-and-production-defaults.md) and [ADR 0024](../architecture/adr/0024-demo-container-deployment.md).
