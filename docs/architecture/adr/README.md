# Architecture Decision Records

Each record explains one decision: its context, what was decided and the consequences. The status is the one written in each file. Numbers are stable and are never reused.

| ADR                                                                    | Decision                                                                 | Phase    | Status                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------- | ---------------------------------------------- |
| [0001](0001-monorepo.md)                                               | pnpm workspaces and Turborepo                                            | 2        | Proposed (see the note below)                  |
| [0002](0002-ai-provider-abstraction.md)                                | Provider-agnostic AI layer                                               | 2–5      | Accepted                                       |
| [0003](0003-child-safety-first.md)                                     | Child safety as an architectural concern                                 | 2–6      | Accepted                                       |
| [0004](0004-derived-learning-progress.md)                              | Learning progress derived from existing records                          | 3        | Accepted; extended by 0019                     |
| [0005](0005-child-data-minimization.md)                                | Child data minimisation                                                  | 3        | Accepted                                       |
| [0006](0006-demo-authentication-and-ownership.md)                      | Demo authentication and ownership checks                                 | 4        | Accepted                                       |
| [0007](0007-authoritative-conversation-rewards.md)                     | Rewards and mission evaluation decided by the server                     | 4        | Accepted                                       |
| [0008](0008-pre-persistence-safety.md)                                 | Mandatory safety check before storing                                    | 4        | Accepted                                       |
| [0009](0009-openai-compatible-runtime.md)                              | One OpenAI-compatible runtime with a safe transport                      | 5        | Accepted                                       |
| [0010](0010-session-provider-pinning.md)                               | Provider and model pinned per session                                    | 5        | Accepted                                       |
| [0011](0011-contextual-safety-policy.md)                               | Contextual, deterministic safety policy                                  | 6        | Accepted; identity rules amended by 0018       |
| [0012](0012-gamification-levels-streaks-and-achievements.md)           | Derived levels, Madrid streaks and event-based badges                    | 7        | Accepted; extended by 0019                     |
| [0013](0013-frontend-bff-and-demo-session.md)                          | Same-origin BFF and shared demo session                                  | 8        | Accepted; amended by 0020, 0021, 0022 and 0024 |
| [0014](0014-frontend-replay-and-celebrations.md)                       | Safe browser retries and limited retention of pending text               | 8        | Accepted                                       |
| [0015](0015-essential-browser-voice.md)                                | Reviewed browser voice that never switches to a remote service by itself | 9        | Accepted                                       |
| [0016](0016-server-avatar-voices.md)                                   | Optional server voices for the avatars                                   | 9        | Accepted; amended by 0024                      |
| [0017](0017-guided-mission-catalogue.md)                               | Guided mission catalogue and rebuildable summary                         | 10       | Accepted                                       |
| [0018](0018-child-may-say-first-name.md)                               | A child may say their first name                                         | 10       | Accepted; amends 0011                          |
| [0019](0019-adult-learning-report.md)                                  | Adult learning report                                                    | 11       | Accepted; extends 0004 and 0012                |
| [0020](0020-quality-gates.md)                                          | Quality gates in CI                                                      | 12       | Accepted; amended by 0021 and 0025             |
| [0021](0021-nextjs-16-upgrade.md)                                      | Next.js 16 upgrade                                                       | After 12 | Accepted; amends 0013 and 0020                 |
| [0022](0022-demo-credentials-rate-limiting-and-production-defaults.md) | Demo credentials, rate limits and production defaults                    | 13       | Accepted; amends 0013                          |
| [0023](0023-realtime-voice.md)                                         | Near real-time voice                                                     | Post-TFM | **Proposed**, not implemented                  |
| [0024](0024-demo-container-deployment.md)                              | Container deployment of the public demo                                  | 13       | Accepted; builds on 0022, amended by 0025      |
| [0025](0025-node-24-vitest-5-nestjs-12-prisma-7.md)                    | Node.js 24, Vitest 5, NestJS 12 and Prisma 7                             | 14       | Accepted; amends 0020 and 0024                 |

ADR 0001 still says "Proposed" in its file, although the repository has used that structure since Phase 2.

## Names used in the project plan

The initial plan named four decision records differently. They correspond to these files:

| Name in the plan              | File                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `001-monorepo`                | [0001](0001-monorepo.md)                                                                                                                         |
| `002-ai-provider-abstraction` | [0002](0002-ai-provider-abstraction.md)                                                                                                          |
| `003-child-safety`            | [0003](0003-child-safety-first.md)                                                                                                               |
| `004-voice-fallback`          | No file of its own: [0015](0015-essential-browser-voice.md) covers the fallback to text and [0016](0016-server-avatar-voices.md) the voice chain |

## Add a record

Use the next free number and the sections Status, Context, Decision and Consequences. If the new record changes an older one, say so in the status of both, and add a row here.
