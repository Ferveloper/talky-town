# TalkyTown documentation

Start with the [project README](../README.md) (in Spanish): what the app does, how to run it and its limits. These pages give the detail. They are in English, except the product scope and the UX flow, which are mostly in Spanish.

## Understand the system

| Document                                       | Question it answers                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| [Architecture](architecture.md)                | Which parts exist, what happens in one conversation turn, how it deploys |
| [Domain model](architecture/domain-model.md)   | Which data is stored and which rules protect it                          |
| [AI providers](ai-providers.md)                | How models are connected, limited and replaced                           |
| [Prompts](prompts.md)                          | What the model is told and what it must return                           |
| [Safety policy](safety.md)                     | How children are protected and where the protection ends                 |
| [Gamification](gamification.md)                | How XP, levels, streaks, badges and missions work                        |
| [Decision records](architecture/adr/README.md) | Why it was built this way                                                |

## Run and operate it

| Document                                                    | Use it to                                               |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| [Local development](setup/local-development.md)             | Install and run the project on your machine             |
| [Web walkthrough](setup/phase8-frontend-walkthrough.md)     | Follow a guided demonstration and run the browser tests |
| [API walkthrough](setup/phase4-demo-walkthrough.md)         | Try the API from Swagger                                |
| [Real providers](setup/phase5-real-provider-walkthrough.md) | Connect Ollama, LM Studio, llama.cpp or a cloud service |
| [Gamification](setup/phase7-gamification-walkthrough.md)    | Check rewards and use the maintenance commands          |
| [Browser voice](setup/phase9-voice-walkthrough.md)          | Try the microphone and the browser voices               |
| [Server voices](setup/phase9-enhanced-voices.md)            | Start the optional speech service                       |
| [Deployment](deployment.md)                                 | Deploy, update and recover the public demo              |

## API contracts

Each document adds to the previous ones: [backend](api/phase4-backend-contracts.md), [providers](api/phase5-provider-contracts.md), [gamification](api/phase7-gamification-contracts.md), [missions](api/phase10-mission-contracts.md) and [adult progress](api/phase11-adult-progress-contracts.md). With the project running locally, Swagger is at `http://localhost:3001/docs`.

## Product and design

- [Product scope](product-scope.md) and [UX flow](ux-flow.md).
- [Design system](design/design-system.md) and [origin of the avatar images](design/phase8-avatar-provenance.md).
- [Screenshots](screenshots/).

## Development

- [Project structure and scripts](development/project-structure.md), [conventions](development/conventions.md) and [testing strategy](development/testing-strategy.md).
- [Phase history](development/phase-history.md), with the report or checklist of every phase.
- Working with AI tools: [guidelines](development/ai-development-guidelines.md) and the [prompt used in Phase 2](development/codex-phase2-prompt.md).
- Research: [real-time voice](research/realtime-voice.md), the basis of the proposed [ADR 0023](architecture/adr/0023-realtime-voice.md).
