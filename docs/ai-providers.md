# AI providers

TalkyTown talks to language models through one interface, `AiProvider`, defined in [`packages/ai-core`](../packages/ai-core/src/index.ts). The conversation code does not know which provider answers. Decisions: [ADR 0002](architecture/adr/0002-ai-provider-abstraction.md), [ADR 0009](architecture/adr/0009-openai-compatible-runtime.md) and [ADR 0010](architecture/adr/0010-session-provider-pinning.md). HTTP routes and error details: [Phase 5 contracts](api/phase5-provider-contracts.md).

## Provider types

| Type                      | What it is                                                                   | API key                       | Timeout per attempt |
| ------------------------- | ---------------------------------------------------------------------------- | ----------------------------- | ------------------- |
| `mock`                    | Deterministic replies computed inside the API. No network and no cost.       | None                          | 3 s                 |
| `openai-compatible-cloud` | Any HTTPS service that implements Chat Completions.                          | `AI_CLOUD_API_KEY` (required) | 30 s                |
| `local-openai-compatible` | A server on your machine or network, such as Ollama, LM Studio or llama.cpp. | `AI_LOCAL_API_KEY` (optional) | 60 s                |

The Mock follows the guided missions, replies to each objective and corrects four common mistakes: "I likes", "I has", "a apple" and "she like". In free conversation it answers with fixed prompts, so it is enough for a demo and for tests, not for an open dialogue.

The cloud and local types share one adapter, `OpenAiCompatibleProvider`. It sends a non-streaming request with `temperature: 0.2` and `max_tokens: 512`.

## Where configuration lives

| Data                                 | Place                                                               | Who changes it                                               |
| ------------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------ |
| Active provider, URL and model       | PostgreSQL, `AiProviderConfig`, one row per adult and type          | The adult, in **Adultos → Configurar IA** or through the API |
| API keys                             | Environment variables                                               | The server administrator                                     |
| Allowed destinations, timeouts, size | [`config/ai-runtime-policy.json`](../config/ai-runtime-policy.json) | The server administrator; restart the API afterwards         |

Keys are never accepted or returned over HTTP. Saving, activating and testing are three separate actions: activating checks that the configuration is complete, and only testing (or a real message) proves that the provider works.

## URL policy

An adult can type any URL, so the API treats it as untrusted input. This prevents it from being used to reach internal services (SSRF).

- **Cloud:** only HTTPS, and the origin must be listed in `cloudOrigins`. The list is **empty by default**, so no cloud provider works until an administrator authorises it. Every resolved address must be public.
- **Local:** host, port and address range must match an entry of `localHosts`. By default that means the loopback interface on ports 11434 and 1234, the usual ones of Ollama and LM Studio.
- **Always rejected:** credentials, query strings or fragments in the URL, link-local and reserved addresses, and redirects.
- The API resolves the name, checks the addresses and connects to the address it checked. Responses over 64 KiB are discarded.

The code is in [`provider-url-policy.service.ts`](../apps/api/src/ai-providers/provider-url-policy.service.ts) and [`safe-fetch-transport.service.ts`](../apps/api/src/ai-providers/safe-fetch-transport.service.ts).

## Provider and model are pinned per session

When a conversation starts, the active provider type and model are copied to `ConversationSession`. Every later message uses those values, even if the adult activates another provider in between. The change applies to new conversations only. The URL of a provider cannot change while it has active sessions (`409 PROVIDER_CONFIG_IN_USE`).

## Response contract

Every provider, the Mock included, must return an `AiConversationResponse`. The Zod schema is in [`ai-response.schema.ts`](../packages/ai-core/src/ai-response.schema.ts) and rejects unknown keys.

| Field           | Content                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reply`         | Text of the avatar, 1–2000 characters.                                                                                                                  |
| `correction`    | Optional. `{ needed: false }`, or `needed: true` with `corrected` and optional `original` and `explanation`. `original` must equal the message sent.    |
| `newVocabulary` | Up to 30 suggested words. They are suggestions: stored vocabulary comes from what the child wrote.                                                      |
| `avatarEmotion` | `happy`, `thinking`, `celebrating` or `encouraging`. It is validated but not stored or sent to the browser; the screen derives the avatar state itself. |
| `safety`        | `{ flagged: false }`, or `flagged: true` with a reason code. A provider can raise a flag, but it cannot switch off `SafetyService`.                     |

There is no field for XP, badges, mission progress or persistence. A response that includes one is invalid. Examples are in [prompts](prompts.md#response-examples).

## Failures never fall back to the Mock

If a real provider fails, the API answers with a controlled code, stores nothing and awards nothing. The child sees a friendly message and a retry button. Replacing the answer with the Mock would hide the failure from the adult who configured the provider.

| Situation                                              | HTTP | Code                              |
| ------------------------------------------------------ | ---- | --------------------------------- |
| No connection, or a 5xx from the provider              | 503  | `PROVIDER_UNAVAILABLE`            |
| The provider reports its own rate limit                | 503  | `PROVIDER_RATE_LIMITED`           |
| Timeout                                                | 504  | `PROVIDER_TIMEOUT`                |
| The provider rejects the key (401 or 403)              | 502  | `PROVIDER_AUTHENTICATION_FAILED`  |
| Invalid response, also after the single repair attempt | 502  | `PROVIDER_INVALID_RESPONSE`       |
| Another 4xx from the provider                          | 502  | `PROVIDER_REQUEST_REJECTED`       |
| URL outside the policy, or a redirect                  | 422  | `PROVIDER_URL_NOT_ALLOWED`        |
| More than five real calls in a minute, or one running  | 429  | `PROVIDER_OPERATION_RATE_LIMITED` |

The last limit is per adult and kept in memory. The only automatic substitute reply belongs to the Mock: if the Mock itself fails during a conversation, the API uses one fixed sentence.

## What has been tested with real models

Automated tests use the Mock or a fake HTTP server and never a real provider. One manual run on 2026-10-09 completed a mission with Qwen3-4B on llama.cpp, with 14–22 seconds per reply on a laptop. In that run the model did **not** correct "I likes dogs", and two smaller models failed the JSON contract. No run with a paid cloud provider, Ollama or LM Studio is recorded. The evidence is in the [real-provider walkthrough](setup/phase5-real-provider-walkthrough.md), which also explains the setup step by step.

## Add a provider

**A service that speaks Chat Completions needs no code:**

1. Add its origin to `cloudOrigins` (or its host, ports and address ranges to `localHosts`) in `config/ai-runtime-policy.json`.
2. Set the key in `.env` and restart the API.
3. In **Adultos → Configurar IA** save the URL (for example `https://<host>/v1`) and the model, press test, and activate it.

**A different protocol needs a new type:**

1. Implement `AiProvider` in `packages/ai-core`. Reuse `composeConversationPrompt()`, `validateAiResponse()` and `ProviderExecutionError`.
2. Add the name to `AiProviderType` in `packages/shared/src/index.ts`.
3. Register it in [`ai-provider-registry.service.ts`](../apps/api/src/ai-providers/ai-provider-registry.service.ts): `providerTypes`, credentials, `resolve()` and `runtime()`. Extend the URL policy, `SetActiveAiProviderDto`, the validation of its key and the Swagger contracts.
4. In the web app, extend `provider()` in `lib/server/bff.ts` and the names in `provider-settings.tsx`.
5. Test success, invalid response, timeout and failure without stored turns or XP. Use a fake server.
6. Record the decision in an ADR and update this page.

Conversations, safety and rewards do not change in either case.
