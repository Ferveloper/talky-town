// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpeechProviderInfo, TurnResponse } from "@talkytown/shared";
import { ServerSynthesis } from "../lib/speech/server-synthesis";
import { BrowserSynthesis } from "../lib/speech/browser-synthesis";
import { voicePlan } from "../lib/speech/voice-plan";
import { useSpeechOutput } from "../components/conversation/use-speech-output";
import { installSynthesis, localVoices } from "./speech-fakes";

class FakeAudio {
  static instances: FakeAudio[] = [];
  static reject: DOMException | undefined;
  src = "";
  preload = "";
  paused = true;
  onplaying: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  plays: string[] = [];
  constructor() {
    FakeAudio.instances.push(this);
  }
  play() {
    this.plays.push(this.src);
    if (FakeAudio.reject && !this.src.startsWith("data:")) return Promise.reject(FakeAudio.reject);
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  load() {}
}

const ready = (provider: SpeechProviderInfo["provider"], extra = {}): SpeechProviderInfo => ({
  provider,
  processing: provider === "edge" ? "cloud" : "local",
  status: "ready",
  locales: ["en", "es"],
  attribution: null,
  ...extra,
});
const audioResponse = () =>
  new Response(new Blob([new Uint8Array([82, 73, 70, 70])]), {
    status: 200,
    headers: { "Content-Type": "audio/wav" },
  });
const errorResponse = (status: number, code: string) =>
  new Response(JSON.stringify({ code }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const turn = { id: "turn-1", role: "avatar", content: "Hello friend!" } as TurnResponse;

let urls: string[];
beforeEach(() => {
  FakeAudio.instances = [];
  FakeAudio.reject = undefined;
  urls = [];
  vi.stubGlobal("Audio", FakeAudio);
  let next = 0;
  URL.createObjectURL = vi.fn(() => {
    const url = `blob:audio-${next++}`;
    urls.push(url);
    return url;
  });
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "speechSynthesis");
  Reflect.deleteProperty(globalThis, "SpeechSynthesisUtterance");
});

describe("voice plan chain", () => {
  const base = {
    locale: "en" as const,
    avatar: "luna",
    providers: [ready("kokoro"), ready("pocket"), ready("edge")],
    failed: new Set<never>(),
    voices: localVoices,
  };
  it("automatic prefers local server models and never selects the cloud voice", () => {
    expect(voicePlan({ ...base, source: "auto" })).toMatchObject({ provider: "kokoro" });
    expect(
      voicePlan({ ...base, source: "auto", providers: [ready("edge"), ready("pocket")] }),
    ).toMatchObject({ provider: "pocket" });
    expect(voicePlan({ ...base, source: "auto", providers: [ready("edge")] })).toMatchObject({
      kind: "browser",
    });
  });
  it("uses the chosen provider and falls back to local browser voices, then text", () => {
    expect(voicePlan({ ...base, source: "edge" })).toMatchObject({ provider: "edge" });
    expect(voicePlan({ ...base, source: "browser" })).toMatchObject({ kind: "browser" });
    const failed = new Set(["kokoro"] as const);
    expect(voicePlan({ ...base, source: "kokoro", failed })).toMatchObject({ kind: "browser" });
    expect(
      voicePlan({
        ...base,
        source: "pocket",
        providers: [ready("pocket", { status: "unavailable" })],
      }),
    ).toMatchObject({ kind: "browser" });
    expect(voicePlan({ ...base, source: "kokoro", failed, voices: [] })).toBeUndefined();
  });
  it("never borrows an English voice for Spanish", () => {
    const englishOnly = [ready("kokoro", { locales: ["en"] })];
    const english = localVoices.filter((voice) => voice.lang.startsWith("en"));
    expect(
      voicePlan({
        ...base,
        locale: "es",
        source: "kokoro",
        providers: englishOnly,
        voices: english,
      }),
    ).toBeUndefined();
  });
});

describe("server synthesis adapter", () => {
  it("requests by identifiers only, follows real playback events and replays from memory", async () => {
    const fetcher = vi.fn(async () => audioResponse());
    const phases: string[] = [];
    const adapter = new ServerSynthesis((phase) => phases.push(phase), fetcher as typeof fetch);
    adapter.speak("session/1", "turn-1", "kokoro");
    expect(phases).toEqual(["preparing"]);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/conversations/sessions/session%2F1/turns/turn-1/speech");
    expect(JSON.parse(String(init.body))).toEqual({ provider: "kokoro" });
    expect(init.headers).toMatchObject({ "X-TalkyTown-Request": "1" });
    const audio = FakeAudio.instances[0]!;
    expect(audio.plays[0]).toMatch(/^data:audio\/wav/);
    await waitFor(() => expect(audio.src).toBe("blob:audio-0"));
    expect(phases).toEqual(["preparing"]);
    audio.onplaying?.();
    expect(phases.at(-1)).toBe("speaking");
    audio.onended?.();
    expect(phases.at(-1)).toBe("ended");
    adapter.speak("session/1", "turn-1", "kokoro");
    await waitFor(() => expect(FakeAudio.instances[1]!.src).toBe("blob:audio-0"));
    expect(fetcher).toHaveBeenCalledTimes(1);
    adapter.purge();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:audio-0");
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });
  it("cancel aborts the download and late audio never plays", async () => {
    let signal: AbortSignal | undefined;
    let resolve!: (response: Response) => void;
    const fetcher = vi.fn((_: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return new Promise<Response>((done) => (resolve = done));
    });
    const phases: string[] = [];
    const adapter = new ServerSynthesis((phase) => phases.push(phase), fetcher as never);
    adapter.speak("s", "t", "pocket");
    adapter.cancel();
    expect(signal?.aborted).toBe(true);
    resolve(audioResponse());
    await new Promise((done) => setTimeout(done, 10));
    expect(FakeAudio.instances[0]!.src).toBe("");
    expect(phases).toEqual(["preparing", "stopped"]);
  });
  it.each([
    [503, "SPEECH_PROVIDER_UNAVAILABLE", "SPEECH_PROVIDER_UNAVAILABLE"],
    [503, "SPEECH_DISABLED", "SPEECH_PROVIDER_UNAVAILABLE"],
    [429, "SPEECH_BUSY", "SPEECH_BUSY"],
    [504, "BACKEND_TIMEOUT", "SPEECH_TIMEOUT"],
    [409, "SAFETY_REVIEW_REQUIRED", "SAFETY_REVIEW_REQUIRED"],
    [500, "WHATEVER", "SPEECH_FAILED"],
  ])("maps %s %s to %s", async (status, code, expected) => {
    const states: [string, string | undefined][] = [];
    const adapter = new ServerSynthesis(
      (phase, failure) => states.push([phase, failure]),
      (async () => errorResponse(status, code)) as never,
    );
    adapter.speak("s", "t", "kokoro");
    await waitFor(() => expect(states.at(-1)).toEqual(["failed", expected]));
  });
  it("expired authentication notifies the app shell", async () => {
    const expired = vi.fn();
    window.addEventListener("talkytown:auth-expired", expired);
    const adapter = new ServerSynthesis(vi.fn(), (async () =>
      errorResponse(401, "UNAUTHORIZED")) as never);
    adapter.speak("s", "t", "kokoro");
    await waitFor(() => expect(expired).toHaveBeenCalledTimes(1));
    window.removeEventListener("talkytown:auth-expired", expired);
  });
  it("reports blocked autoplay and non-audio responses", async () => {
    FakeAudio.reject = new DOMException("blocked", "NotAllowedError");
    const states: (string | undefined)[] = [];
    const adapter = new ServerSynthesis((_, failure) => states.push(failure), (async () =>
      audioResponse()) as never);
    adapter.speak("s", "t", "kokoro");
    await waitFor(() => expect(states.at(-1)).toBe("SPEECH_PLAYBACK_BLOCKED"));
    const html = new ServerSynthesis(
      (_, failure) => states.push(failure),
      (async () => new Response("<html>", { headers: { "Content-Type": "text/html" } })) as never,
    );
    html.speak("s", "t", "kokoro");
    await waitFor(() => expect(states.at(-1)).toBe("SPEECH_FAILED"));
  });
  it("times out a stalled preparation", async () => {
    vi.useFakeTimers();
    const phases: string[] = [];
    const adapter = new ServerSynthesis(
      (phase) => phases.push(phase),
      (() => new Promise(() => {})) as never,
    );
    adapter.speak("s", "t", "kokoro");
    act(() => vi.advanceTimersByTime(70_000));
    expect(phases).toEqual(["preparing", "failed"]);
  });
  it("shares document-level coordination with browser synthesis", () => {
    const synthesis = installSynthesis();
    const browser = new BrowserSynthesis(vi.fn());
    browser.speak("Hello!", localVoices[0]!);
    const server = new ServerSynthesis(vi.fn(), (() => new Promise(() => {})) as never);
    server.speak("s", "t", "kokoro");
    expect(synthesis.cancellations).toBe(1);
    const phases: string[] = [];
    const late = new ServerSynthesis(
      (phase) => phases.push(phase),
      (() => new Promise(() => {})) as never,
    );
    late.speak("s", "t", "kokoro");
    browser.speak("Hello!", localVoices[0]!);
    expect(phases).toEqual(["preparing", "stopped"]);
  });
});

describe("speech output hook with server voices", () => {
  function mockProviders(items: SpeechProviderInfo[], speech: () => Response) {
    const fetcher = vi.fn(async (url: string) =>
      url === "/api/speech/providers"
        ? new Response(JSON.stringify({ items }), {
            headers: { "Content-Type": "application/json" },
          })
        : speech(),
    );
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
  }
  it("uses the server voice, then skips a failed provider for local browser voices", async () => {
    installSynthesis();
    const fetcher = mockProviders([ready("kokoro")], () =>
      errorResponse(503, "SPEECH_PROVIDER_UNAVAILABLE"),
    );
    const { result } = renderHook(() => useSpeechOutput("luna", "session-1", "auto"));
    await waitFor(() => expect(result.current.planFor(turn)).toMatchObject({ provider: "kokoro" }));
    act(() => result.current.play(turn));
    await waitFor(() => expect(result.current.phase).toBe("failed"));
    expect(result.current.failure).toBe("SPEECH_PROVIDER_UNAVAILABLE");
    expect(result.current.planFor(turn)).toMatchObject({ kind: "browser" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("purges replay audio on session clearing and page hide", async () => {
    installSynthesis();
    mockProviders([ready("kokoro")], audioResponse);
    const { result } = renderHook(() => useSpeechOutput("luna", "session-1", "kokoro"));
    await waitFor(() => expect(result.current.planFor(turn)).toMatchObject({ provider: "kokoro" }));
    act(() => result.current.play(turn));
    await waitFor(() => expect(urls).toHaveLength(1));
    act(() => window.dispatchEvent(new Event("pagehide")));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:audio-0");
    expect(result.current.phase).toBe("stopped");
  });
});
