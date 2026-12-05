import type { ServerSpeechProvider } from "@talkytown/shared";
import { claimSpeech } from "./coordinator";
import type { OutputPhase } from "./contracts";

export type ServerSpeechFailure =
  | "SPEECH_PROVIDER_UNAVAILABLE"
  | "SPEECH_BUSY"
  | "SPEECH_TIMEOUT"
  | "SPEECH_UPSTREAM_FAILED"
  | "SPEECH_PLAYBACK_BLOCKED"
  | "SAFETY_REVIEW_REQUIRED"
  | "UNAUTHORIZED"
  | "SPEECH_FAILED";

const PREPARE_MS = 70_000;
const PLAY_MS = 180_000;
const CACHE_LIMIT = 6;
// 44-byte silent WAV played inside the click so later async playback stays unlocked (iOS).
const SILENCE =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

/**
 * Plays audio synthesized by the TalkyTown server for one stored avatar turn. Audio lives
 * only in memory as blob URLs for Replay, bounded and revoked on dispose/purge; nothing is
 * written to storage. Requests carry identifiers only, never reply text.
 */
export class ServerSynthesis {
  private generation = 0;
  private controller?: AbortController;
  private audio?: HTMLAudioElement;
  private timer?: ReturnType<typeof setTimeout>;
  private release?: () => void;
  private cache = new Map<string, string>();

  constructor(
    private state: (phase: OutputPhase, failure?: ServerSpeechFailure) => void,
    private fetcher: typeof fetch = (...args) => fetch(...args),
  ) {}

  speak(sessionId: string, turnId: string, provider: ServerSpeechProvider) {
    this.dispose();
    const generation = ++this.generation;
    const current = () => generation === this.generation;
    const audio = new Audio();
    this.audio = audio;
    audio.preload = "auto";
    try {
      audio.src = SILENCE;
      void audio.play()?.catch(() => undefined);
    } catch {
      /* Unlock attempt only. */
    }
    this.release = claimSpeech(() => this.cancel());
    this.state("preparing");
    const failed = (failure: ServerSpeechFailure) => {
      if (!current()) return;
      this.dispose();
      this.state("failed", failure);
    };
    this.timer = setTimeout(() => {
      if (current()) {
        this.controller?.abort();
        failed("SPEECH_TIMEOUT");
      }
    }, PREPARE_MS);
    const key = `${sessionId}:${turnId}:${provider}`;
    const cached = this.cache.get(key);
    const source = cached
      ? Promise.resolve(cached)
      : this.download(sessionId, turnId, provider).then((url) => {
          this.remember(key, url);
          return url;
        });
    source
      .then((url) => {
        if (!current()) return;
        audio.onplaying = () => {
          if (!current()) return;
          clearTimeout(this.timer);
          this.timer = setTimeout(() => failed("SPEECH_FAILED"), PLAY_MS);
          this.state("speaking");
        };
        audio.onended = () => {
          if (!current()) return;
          this.dispose();
          this.state("ended");
        };
        audio.onerror = () => failed("SPEECH_FAILED");
        audio.src = url;
        const playing = audio.play();
        if (playing)
          playing.catch((error: unknown) =>
            failed(
              error instanceof DOMException && error.name === "NotAllowedError"
                ? "SPEECH_PLAYBACK_BLOCKED"
                : "SPEECH_FAILED",
            ),
          );
      })
      .catch((error: unknown) =>
        failed(error instanceof SpeechError ? error.code : "SPEECH_FAILED"),
      );
  }

  cancel() {
    this.dispose();
    this.state("stopped");
  }

  /** Stop playback and pending downloads; keeps replay audio. */
  dispose() {
    this.generation++;
    clearTimeout(this.timer);
    this.controller?.abort();
    this.controller = undefined;
    if (this.audio) {
      const audio = this.audio;
      audio.onplaying = audio.onended = audio.onerror = null;
      try {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      } catch {
        /* Element unavailable. */
      }
      this.audio = undefined;
    }
    this.release?.();
    this.release = undefined;
  }

  /** Drop all in-memory replay audio (navigation, logout, page hide). */
  purge() {
    this.dispose();
    for (const url of this.cache.values()) URL.revokeObjectURL(url);
    this.cache.clear();
  }

  private async download(sessionId: string, turnId: string, provider: ServerSpeechProvider) {
    const controller = new AbortController();
    this.controller = controller;
    let response: Response;
    try {
      response = await this.fetcher(
        `/api/conversations/sessions/${encodeURIComponent(sessionId)}/turns/${encodeURIComponent(
          turnId,
        )}/speech`,
        {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
          headers: { "Content-Type": "application/json", "X-TalkyTown-Request": "1" },
          body: JSON.stringify({ provider }),
        },
      );
    } catch {
      throw new SpeechError("SPEECH_FAILED");
    }
    if (!response.ok) {
      const code = await response
        .json()
        .then((body: { code?: string }) => body.code)
        .catch(() => undefined);
      if (response.status === 401) window.dispatchEvent(new Event("talkytown:auth-expired"));
      throw new SpeechError(knownFailure(code));
    }
    const type = response.headers.get("content-type")?.split(";")[0] ?? "";
    if (!["audio/wav", "audio/mpeg"].includes(type)) throw new SpeechError("SPEECH_FAILED");
    return URL.createObjectURL(await response.blob());
  }

  private remember(key: string, url: string) {
    this.cache.set(key, url);
    while (this.cache.size > CACHE_LIMIT) {
      const [oldest, value] = this.cache.entries().next().value as [string, string];
      URL.revokeObjectURL(value);
      this.cache.delete(oldest);
    }
  }
}

class SpeechError extends Error {
  constructor(readonly code: ServerSpeechFailure) {
    super(code);
  }
}

function knownFailure(code: string | undefined): ServerSpeechFailure {
  const known: ServerSpeechFailure[] = [
    "SPEECH_PROVIDER_UNAVAILABLE",
    "SPEECH_BUSY",
    "SPEECH_TIMEOUT",
    "SPEECH_UPSTREAM_FAILED",
    "SAFETY_REVIEW_REQUIRED",
    "UNAUTHORIZED",
  ];
  if (code === "SPEECH_DISABLED" || code === "SPEECH_SERVICE_UNAVAILABLE")
    return "SPEECH_PROVIDER_UNAVAILABLE";
  if (code === "BACKEND_TIMEOUT") return "SPEECH_TIMEOUT";
  return known.find((item) => item === code) ?? "SPEECH_FAILED";
}
