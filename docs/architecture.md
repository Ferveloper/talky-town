# Architecture

How TalkyTown is built, how one conversation turn travels through it and how the public demo is deployed. Decisions and their reasons are in the [ADR index](architecture/adr/README.md); tables and invariants are in the [domain model](architecture/domain-model.md).

## Components

```mermaid
flowchart LR
    subgraph device["Browser"]
        ui["React screens<br/>child and adult"]
        speechapi["Web Speech API<br/>recognition and local voices"]
    end
    subgraph web["apps/web (Next.js)"]
        pages["Pages and layouts"]
        bff["BFF route handlers<br/>/api/*, server-only"]
    end
    subgraph api["apps/api (NestJS)"]
        conv["Conversations"]
        safety["SafetyService"]
        game["GamificationService<br/>MissionEvaluationService"]
        prov["AiProvidersService"]
        mock["Mock provider<br/>(in process)"]
        voice["SpeechService"]
    end
    db[("PostgreSQL")]
    sidecar["apps/speech<br/>Python sidecar (optional)"]
    llm["OpenAI-compatible server<br/>cloud or local (optional)"]

    ui <--> speechapi
    ui -->|"same origin, HttpOnly cookie"| bff
    pages --> ui
    pages -->|"login mode, adult identity"| api
    bff -->|"HTTP + Bearer JWT"| api
    conv --> safety
    conv --> game
    conv --> prov
    prov --> mock
    prov -->|"allow-listed URL only"| llm
    voice -->|"shared token"| sidecar
    api -->|"Prisma"| db
```

| Part                                      | Responsibility                                                                                                                                                                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`apps/web`](../apps/web)                 | Spanish UI and a backend-for-frontend (BFF). The browser only calls `/api/*` on its own origin. The BFF keeps the JWT in an `HttpOnly` cookie, checks `Origin` on every write and forwards to the API.     |
| [`apps/api`](../apps/api)                 | All business rules: authentication and ownership, profiles, missions, conversations, safety, rewards, progress, provider configuration and speech access. Swagger is served at `/docs` outside production. |
| [`packages/shared`](../packages/shared)   | Types and contracts used by both apps, the mission catalogue and the reviewed safety responses.                                                                                                            |
| [`packages/ai-core`](../packages/ai-core) | The `AiProvider` interface, the Mock, the OpenAI-compatible adapter, the prompt and the strict response schema. It knows nothing about XP or persistence.                                                  |
| [`apps/speech`](../apps/speech)           | Optional FastAPI service that turns stored avatar replies into audio. Without it the browser uses its own local voices, or the child reads the text.                                                       |
| PostgreSQL                                | The only store. There is no cache server or message queue.                                                                                                                                                 |

Related decisions: [monorepo](architecture/adr/0001-monorepo.md), [BFF and session cookie](architecture/adr/0013-frontend-bff-and-demo-session.md), [server voices](architecture/adr/0016-server-avatar-voices.md).

## One conversation turn

The child sends a message. The code is `ConversationsService.message()` in [`conversations.service.ts`](../apps/api/src/conversations/conversations.service.ts) and `ConversationStoreService.persist()` in [`conversation-store.service.ts`](../apps/api/src/conversations/conversation-store.service.ts).

```mermaid
sequenceDiagram
    autonumber
    actor Child
    participant BFF as Next.js BFF
    participant Conv as ConversationsService
    participant Safety as SafetyService
    participant AI as AiProvidersService
    participant Store as ConversationStoreService
    participant Game as GamificationService
    participant DB as PostgreSQL

    Child->>BFF: message + requestId (UUID)
    BFF->>Conv: POST /conversations/sessions/:id/messages
    Conv->>Store: already committed for this requestId?
    Store-->>Conv: no (a yes returns the stored result)
    Conv->>Store: read the session, check that it is active
    Conv->>Safety: screen child input
    alt input blocked
        Safety-->>Conv: category, reason, template
        Note over Conv,AI: the provider is never called
    else input accepted
        Conv->>AI: resolve the provider and model pinned to the session
        Conv->>Safety: filter unsafe turns out of the history
        Conv->>Conv: evaluate mission progress (projection for the prompt)
        Conv->>AI: generate the reply
        AI->>AI: parse the JSON and validate it with Zod
        AI-->>Conv: AiConversationResponse
        Conv->>Safety: screen every generated text field
    end
    Conv->>Store: persist (accepted or blocked)
    rect rgb(235, 244, 250)
        Note over Store,DB: one short transaction
        Store->>DB: lock rows, recheck requestId and session snapshot
        alt accepted
            Store->>DB: child turn, correction, mission progress
            Store->>Game: award
            Game->>DB: XP events, vocabulary, badges, cached totals
            Store->>DB: avatar turn with the reply
        else blocked
            Store->>DB: coded SafetyEvent (no child text)
            Store->>DB: avatar turn with a reviewed response
        end
    end
    Store-->>Conv: stored result
    Conv->>Safety: review the turns about to be returned
    Conv-->>BFF: turns, XP, badges, session
    BFF-->>Child: reply, correction and rewards
```

What the order guarantees:

- **Safety runs twice around the provider.** Unsafe input never reaches it, and unsafe output is discarded whole. A blocked turn stores a code, never the text ([safety policy](safety.md)).
- **Schema validation comes before the safety review of the output.** A real provider gets one repair attempt after an invalid response; a second one ends in a controlled error ([AI providers](ai-providers.md)).
- **A provider failure writes nothing.** Inference happens outside the transaction, so there is no turn and no XP to undo.
- **Rewards belong to the server.** The mission is evaluated again inside the transaction. The provider response has no field for XP, badges or progress ([gamification](gamification.md)).
- **Retries are safe.** The `requestId` produces the database IDs, so sending the same request again returns the stored result without new XP. If the session changed during inference the operation is recalculated, up to three attempts, and then fails with `409 CONCURRENT_UPDATE`.
- **The last review happens after the commit.** If stored content no longer passes the rules, the response is `409 SAFETY_REVIEW_REQUIRED`.

Listening to a reply is a separate request. The browser sends only the turn identifier; the API reads the text from PostgreSQL, reviews it and asks the sidecar for the audio, which is never stored.

## Deployment

The public demo is one Docker Compose stack ([`deploy/demo`](../deploy/demo/README.md)) on one Linux server, published with Tailscale Funnel.

```mermaid
flowchart TB
    visitor["Visitor's browser"]
    funnel["Tailscale Funnel<br/>public HTTPS"]
    subgraph host["Server"]
        loop["127.0.0.1:3100"]
        subgraph front["frontend network"]
            web["web<br/>Next.js"]
        end
        subgraph back["backend network (internal, no route out)"]
            api["api<br/>NestJS"]
            migrate["migrate<br/>one-shot: migrations and seed"]
            pg[("postgres 16")]
            speech["speech<br/>Kokoro on CPU"]
        end
        models["Voice models<br/>read-only mount"]
        vol[("postgres_data volume")]
    end

    visitor -->|HTTPS| funnel --> loop --> web
    web --> api
    api --> pg
    api --> speech
    migrate -->|"runs before api"| pg
    pg --- vol
    speech --- models
```

`web` is attached to both networks and is the only service with a published port, on the loopback interface. The demo runs the Mock provider only, so it holds no AI keys. Containers drop all Linux capabilities (PostgreSQL gets back the few its startup needs) and have a read-only root filesystem. Operation, variables and rollback are in the [deployment guide](deployment.md); the reasoning is in [ADR 0022](architecture/adr/0022-demo-credentials-rate-limiting-and-production-defaults.md) and [ADR 0024](architecture/adr/0024-demo-container-deployment.md).

Local development uses the same applications without containers. Only PostgreSQL runs in Docker, from the root `docker-compose.yml` ([local development](setup/local-development.md)).

## Known architectural limits

- Rate-limit counters live in the memory of the API process, so the design assumes one API instance.
- One server, with no replica or automatic failover.
- Logout deletes the cookie, but a token already issued stays valid until it expires (two hours at most).
