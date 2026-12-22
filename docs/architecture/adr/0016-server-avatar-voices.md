# ADR 0016 — Optional server avatar voices (Phase 9 Level 2)

## Status

Accepted for Phase 9 Level 2. Default provider decided on 2026-12-05 from the benchmark and
listening rubric in the Phase 9 report. Amended by [ADR 0024](0024-demo-container-deployment.md) (Phase 13): Kokoro now runs on the owner's VPS for the public demo, see _Phase 13 deployment_ below.

## Context

Level 1 passed with native browser voices, but real-device evidence showed no local English
voice in Chrome/Edge on the evaluation laptop and low-quality Spanish voices. TalkyTown teaches
English, so the avatar could not speak its main language there. The roadmap's Level 2 asks for
better voices and error handling without turning Phase 9 into speech-to-speech AI.

## Decision

Add an optional Python 3.12 FastAPI sidecar, `apps/speech`, with three providers behind one
contract (`/health`, `/v1/providers`, `/v1/synthesize`):

| Provider                          | Processing                           | Notes                                                                                   |
| --------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------- |
| Kokoro-82M via kokoro-onnx (int8) | Local CPU on the TalkyTown host      | Apache-2.0 weights, not gated; files downloaded explicitly with pinned SHA-256          |
| Pocket TTS (Kyutai)               | Local CPU on the TalkyTown host      | CC-BY-4.0 weights, gated on Hugging Face; English only (licensed catalogue voices only) |
| edge-tts                          | Cloud (Microsoft Edge online voices) | Unofficial, undocumented access; opt-in only, never automatic, never in CI              |

The browser never sends text. It calls
`POST /conversations/sessions/:id/turns/:turnId/speech` with `{ provider }` only. NestJS reads
the turn from PostgreSQL after ownership checks, rejects non-avatar turns, applies the existing
response-boundary review (`assertReturnedTurnsSafe`), derives the presentation locale from the
reviewed safety catalogue (Spanish) or English, and forwards `{provider, locale, avatar, text}`
to the sidecar with a shared bearer token. The sidecar maps provider/locale/avatar to a fixed
catalogue voice; requests cannot name voices or reference audio, so voice cloning is
unreachable. Missing Spanish never borrows an English voice.

The BFF passes audio through with `private, no-store`. The web client keeps audio only as
bounded in-memory blob URLs for Replay, revoked on navigation, page hide, logout and auth
expiry. Nothing is persisted by TalkyTown: no audio files, caches, database rows or logs of
reply text (the sidecar never echoes bodies; validation errors are generic codes).

Voice choice is an adult setting in **Adultos**, stored in React memory per authenticated
identity like the Level 1 recognition choice. Automatic order: Kokoro → Pocket → installed
local browser voice → readable text. A failed server voice is skipped for the rest of the
conversation and the chain continues locally; it never escalates to the cloud. Microsoft Edge
online is used only after the adult explicitly selects it, with a notice that reply text leaves
the server for an unofficial Microsoft service that may stop working. This is not verified
parental consent. **Accepted limitation:** the API trusts the provider named by the
authenticated adult's client; it does not store or verify a consent record server-side, so the
opt-in is enforced by the web client only. Regardless of that choice, reviewed safety responses
(`isReviewedSafetyResponse`) never go to the cloud: the client voices them with the automatic
local order and the API refuses them with `422 SPEECH_CLOUD_NOT_ALLOWED`.

The sidecar binds to 127.0.0.1 by default, bounds text to 2000 characters, serializes CPU work
(`SPEECH_MAX_CONCURRENCY=1`, plus a per-provider synthesis lock for Kokoro and Pocket even if
concurrency is raised), holds the slot until CPU work actually ends after a timeout, cancels
cloud work on timeout and maps failures to controlled codes. Cancellation propagates: the BFF
links the browser's abort to its upstream fetch, NestJS aborts the sidecar call when the client
connection closes, and the sidecar re-checks the connection after queueing and frees the slot
(`499 CLIENT_CLOSED`) before starting CPU work. Timeouts nest: sidecar 55 s (queue 10 s +
synthesis 45 s) < API 60 s < web 70 s < BFF 150 s. NestJS bounds responses to 20 MB, refuses
non-audio content types and redirects, and maps failures to `SPEECH_*` codes. Only provider
failures (`SPEECH_PROVIDER_UNAVAILABLE`, `SPEECH_UPSTREAM_FAILED`, `SPEECH_FAILED`) skip a
provider for the conversation; busy, timeout, blocked playback, expired session and safety
review keep it for the next press. An empty `SPEECH_SERVICE_URL` disables server voices
entirely; Level 1 behavior is unchanged.

## Consequences

- No Prisma schema, migration, conversation DTO, LLM provider or reward changes. Voice still
  grants no XP.
- CI runs the sidecar with fake providers only (`uv sync --locked`, ruff, pytest) and Playwright
  uses a Node stand-in implementing the same HTTP contract. No model, torch or network voice is
  downloaded in CI.
- Local models need CPU/RAM on the host (Kokoro int8 ~92 MB model + 28 MB voices; Pocket needs
  PyTorch CPU). Free hosting tiers may not fit; the public deployment decision belongs to
  Phase 13, where browser voices or the opt-in cloud voice remain available.
- edge-tts can break without notice (token drift, rate limiting, HTTP 403). The app degrades to
  local options and text.
- Licences: kokoro-onnx MIT, Kokoro weights/voices Apache-2.0, espeak-ng GPL-3.0 (phonemizer,
  installed as a dependency, not redistributed); pocket-tts MIT, weights CC-BY-4.0 with per-voice
  licences and attribution shown in the UI; edge-tts LGPL-3.0, Microsoft voices proprietary.
  See `docs/setup/phase9-enhanced-voices.md`.
- Default provider: Kokoro, first in the automatic order `["kokoro", "pocket"]`. Listening
  rubric (one blind rater) overall means: Kokoro 3.63, Edge 3.25, Pocket 2.69. Pocket stays as
  the automatic local fallback by explicit decision of the project owner despite irregular
  scores (`marius` scored adherence 1/5 on two phrases). This is a known risk.
- No streaming or sentence chunking in this phase. Kokoro median latency is 2.1–2.5 s on the
  x86_64 laptop (max about 4.5 s) and 1.75 s on OCI aarch64, and replies are short. Revisit if
  the wait proves noticeable; recorded as technical debt in the Phase 9 report.
- Spanish voice quality is weak across providers (child suitability Kokoro 2.0, Edge 1.5). In
  the app, Spanish is heard only in reviewed safety replies, which are always local. Recorded as
  technical debt.
- Cancelling does not stop synthesis already running in the sidecar: it finishes and is
  discarded. Only queued requests are dropped.

## Phase 13 deployment

The public demo runs the Kokoro sidecar as a container on the owner's Oracle ARM64 VPS, answering the question this ADR left to Phase 13 (whether free hosting fits). It does fit on a small CPU-only host:

- Only Kokoro is enabled (`SPEECH_PROVIDERS=kokoro`), with one synthesis at a time (`SPEECH_MAX_CONCURRENCY=1`) and limits of 1 CPU and 1.5 GB of memory. Pocket TTS (gated weights, PyTorch) and the online Edge voice are not deployed, so the demo sends no text to a third party.
- The sidecar sits on the internal compose network with the shared `SPEECH_SERVICE_TOKEN`; only the API reaches it. The model files are downloaded and verified by `deploy.sh` and mounted read-only. Nothing is stored.
- The Phase 13 browser checks (`pnpm e2e:demo`, with credentials) assert a real `200 audio/*` response from this sidecar after a mission turn; the latency figures above remain the reference.
- The sidecar is optional for the deploy: if it is unhealthy the stack stays up and avatars fall back to browser voices and then text, as designed here.

See [deployment](../../deployment.md).
