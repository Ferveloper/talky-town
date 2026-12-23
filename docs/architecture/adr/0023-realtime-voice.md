# ADR 0023 — Near real-time voice through a streaming cascade with a text checkpoint

## Status

Proposed (2026-12-19). Research only: nothing is implemented in Phase 13. Evidence, sources
and unverified claims are in [`docs/research/realtime-voice.md`](../../research/realtime-voice.md).
Acceptance needs a post-TFM phase, measured proof-of-concept results and the owner's decision
on the open choices below.

## Context

The voice path of ADR 0015 and ADR 0016 is turn-based and human-gated:

1. Browser recognition produces an editable draft that the child confirms.
2. The confirmed text goes through the BFF to NestJS.
3. `SafetyService` screens the child input.
4. A non-streaming OpenAI-compatible call returns the strict `AiConversationResponse` JSON
   (`stream: false`, `max_tokens: 512`, one retry).
5. `SafetyService` screens every generated field and the turn is persisted.
6. Later, a manual Play triggers whole-utterance Kokoro synthesis: median 1.75 s on the OCI
   aarch64 VM, and first audio equals total synthesis time.

Estimated machine time from confirm to first audio is 3.5–6 s. The review, confirm and Play
steps add more time than any model.

As of December 2026:

- **Cloud realtime speech-to-speech APIs** reach 0.41–1.4 s to first audio. Their fastest modes
  play model audio before any server can read the text.
- **Terms on minors:** Google (Gemini API and Vertex) excludes services likely to be accessed by
  under-18s. ElevenLabs excludes them without written approval. OpenAI requires zero data
  retention before processing personal data of under-13s.
- **Open full-duplex models** (Moshi, PersonaPlex, AmphionLive) need A100-class GPUs. They emit
  text in lockstep with audio, so the app could only cut audio after it starts.
- **CPU fit:** no end-to-end speech model found runs in real time on the 4-core Ampere VM.
- **Children's speech recognition** reaches 40% or higher WER for ages 5–8. Large ASR models
  silently correct 26% of frequent learner errors (one 2024 study).

AGENTS.md sections 7 and 8 and `docs/safety.md` require four things:

- `SafetyService` inspects the text of both child input and provider output before anything is
  played.
- Raw audio is never persisted.
- Providers never decide XP, badges or mission progress.
- Real-provider failures never fall back to Mock.

## Decision (proposed)

1. **Target architecture: a streaming cascade with a mandatory text checkpoint.** The chain is:
   speech in, a confirmed or end-of-turn transcript, `SafetyService`, then a streaming LLM with
   `reply` first in the schema. A sentence chunker then sends each sentence through
   `SafetyService` to a fixed-catalogue TTS voice, and a browser playback queue plays it.
   Gamification and mission evaluation keep consuming only the final validated envelope.
2. **Native speech-to-speech is not admissible in audio-out mode.** This covers browser-direct
   WebRTC realtime and full-duplex models streamed to the client. A realtime vendor may be added
   later only as a provider in text-out mode, or behind a server relay that holds audio until
   `SafetyService` clears the text. It must be pinned per session and never fall back to Mock.
   Gemini Live is excluded while Google's under-18 terms apply.
3. **Stage 0 (current stack, no new data flows):**
   - Stream the OpenAI-compatible adapter with partial-JSON parsing and sentence chunking.
   - Screen each sentence, then synthesize it with Kokoro.
   - Stream per-sentence audio through the BFF to a browser queue.
   - Make the Mock provider stream deterministically.
   - Pre-synthesize the persisted reply so Play is near-instant.
   - Offer optional adult-controlled autoplay. Reviewed safety responses never autoplay and never
     use a cloud voice.
   - Benchmark Supertonic-3 and Pocket TTS streaming (no-cloning checkpoint) against Kokoro on
     OCI.
4. **Release policy for streamed output.** Start with **gated release**: synthesize sentences
   speculatively, but release audio only after the whole envelope validates. This keeps "rejected
   output is discarded entirely". **Sentence release** plays each screened sentence at once and
   replaces the rest with a safe line on a later failure. It requires amending `docs/safety.md`
   in its own ADR.
5. **Stage 1 (optional, separate ADR):** server-side streaming STT on CPU. Candidates are
   Nemotron Speech Streaming int4 or sherpa-onnx Zipformer, with Silero VAD and Smart Turn v3.1.
   This reverses ADR 0015's "TalkyTown never receives audio". It needs parental consent (Spain:
   under 14), a DPIA, in-memory processing only and no speaker identification. The editable
   draft stays for ages 5–8.
6. **Stage 2 (optional, separate ADR):** an EU-region premium provider in text-out or relay
   mode. Candidates are Azure Voice Live in the EU Data Zone, Nova 2 Sonic in eu-north-1, or
   OpenAI Realtime with zero data retention. Each needs parental consent and a written review of
   the vendor's terms on minors.

## Proof-of-concept targets

| Metric                                         | Stage 0                  | Stage 1                  |
| ---------------------------------------------- | ------------------------ | ------------------------ |
| Confirm to first audible sample (autoplay)     | p50 ≤ 1.5 s, p95 ≤ 2.5 s | —                        |
| End of child speech to first audible sample    | —                        | p50 ≤ 1.2 s, p95 ≤ 2.0 s |
| Play press to audio (pre-synthesized)          | p50 ≤ 0.3 s              | p50 ≤ 0.3 s              |
| Unscreened sentences played (test-enforced)    | 0                        | 0                        |
| Concurrent sessions on OCI without p95 regress | ≥ 2                      | ≥ 2 with STT             |

**How to measure:**

- Client timestamps: confirm or VAD end of speech, and the first sample played
  (`AudioContext.currentTime`).
- Server spans: first LLM token, first complete sentence, screening done, TTS start and end.
- Load: a fixed script of at least 100 turns against Mock and one real provider, on the laptop
  and the OCI VM.
- Report: p50 and p95 per span.

## Consequences

- No change to rewards, mission evaluation, provider pinning or the Mock-fallback rule.
  `AiConversationResponse` may need `reply` as its first generated key. The field set and strict
  validation stay unchanged.
- **Safety still decides playback:** the latency floor includes a one-sentence hold-back,
  estimated at +0.2–0.5 s plus deterministic screening in milliseconds.
- **CPU contention:** STT, TTS and the API share 4 cores. Today `SPEECH_MAX_CONCURRENCY=1`
  serializes synthesis.
- **Child speech and learner errors:** these limit quality more than latency does. Plan a small
  parent-consented test set to measure WER and learner-error preservation.
- **Legal and terms review:** EU AI Act Art. 50(1) disclosure applies since 2 Aug 2026, and
  emotion recognition in education is banned. `avatarEmotion` stays an output, never inferred
  from the child's voice. Provider terms on minors must be reviewed in writing before any cloud
  speech provider is enabled.

## Open questions for the owner

- Gated release or sentence release for streamed replies?
- Is autoplay of screened sentences acceptable as an adult setting, and from which age band?
- Will a post-TFM product accept server-side audio processing (Stage 1) with parental consent,
  or must recognition stay in the browser?
- Is a GPU or a paid EU cloud provider within budget for Stage 2?
