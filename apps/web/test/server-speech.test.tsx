// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpeechProviderInfo, TurnResponse } from "@talkytown/shared";
import { reviewedSafetyResponses } from "@talkytown/shared";
import { ServerSynthesis, type ServerSpeechFailure } from "../lib/speech/server-synthesis";
import { BrowserSynthesis } from "../lib/speech/browser-synthesis";
import { voicePlan } from "../lib/speech/voice-plan";
import { useSpeechProviders } from "../lib/speech/use-speech-providers";
import { useSpeechOutput } from "../components/conversation/use-speech-output";
import { SpeechOutputControls } from "../components/conversation/speech-output-controls";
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

describe("reviewed safety responses", () => {
  const base = {
    locale: "es" as const,
    avatar: "luna",
    providers: [ready("kokoro"), ready("pocket"), ready("edge")],
    failed: new Set<never>(),
    voices: localVoices,
    reviewedSafety: true,
  };
  it("replace the adult's cloud choice with local voices: kokoro, pocket, browser, text", () => {
    expect(voicePlan({ ...base, source: "edge" })).toMatchObject({ provider: "kokoro" });
    const noKokoro = [ready("edge"), ready("pocket")];
    expect(voicePlan({ ...base, source: "edge", providers: noKokoro })).toMatchObject({
      provider: "pocket",
    });
    expect(voicePlan({ ...base, source: "edge", providers: [ready("edge")] })).toMatchObject({
      kind: "browser",
    });
    expect(
      voicePlan({ ...base, source: "edge", providers: [ready("edge")], voices: [] }),
    ).toBeUndefined();
    // Ordinary replies keep the adult's informed cloud choice.
    expect(voicePlan({ ...base, source: "edge", reviewedSafety: false })).toMatchObject({
      provider: "edge",
    });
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
  const speechCalls = (fetcher: ReturnType<typeof mockProviders>) =>
    fetcher.mock.calls.filter(([url]) => url !== "/api/speech/providers") as unknown as [
      string,
      RequestInit,
    ][];
  it.each<[ServerSpeechFailure, boolean, () => Response]>([
    ["SPEECH_PROVIDER_UNAVAILABLE", true, () => errorResponse(503, "SPEECH_PROVIDER_UNAVAILABLE")],
    ["SPEECH_UPSTREAM_FAILED", true, () => errorResponse(502, "SPEECH_UPSTREAM_FAILED")],
    ["SPEECH_FAILED", true, () => errorResponse(500, "SYNTHESIS_FAILED")],
    ["SPEECH_BUSY", false, () => errorResponse(429, "SPEECH_BUSY")],
    ["SPEECH_TIMEOUT", false, () => errorResponse(504, "SPEECH_TIMEOUT")],
    ["SPEECH_PLAYBACK_BLOCKED", false, audioResponse],
    ["UNAUTHORIZED", false, () => errorResponse(401, "UNAUTHORIZED")],
    ["SAFETY_REVIEW_REQUIRED", false, () => errorResponse(409, "SAFETY_REVIEW_REQUIRED")],
  ])("%s skips the provider for this conversation: %s", async (code, skipped, respond) => {
    installSynthesis();
    if (code === "SPEECH_PLAYBACK_BLOCKED")
      FakeAudio.reject = new DOMException("blocked", "NotAllowedError");
    let response = respond;
    const fetcher = mockProviders([ready("kokoro")], () => response());
    const { result } = renderHook(() => useSpeechOutput("luna", "session-1", "auto"));
    await waitFor(() => expect(result.current.planFor(turn)).toMatchObject({ provider: "kokoro" }));
    act(() => result.current.play(turn));
    if (code === "UNAUTHORIZED") {
      // Expired session: the shell purges audio; the provider stays usable after login.
      await waitFor(() => expect(result.current.phase).toBe("stopped"));
    } else {
      await waitFor(() => expect(result.current.phase).toBe("failed"));
      expect(result.current.failure).toBe(code);
    }
    expect(result.current.planFor(turn)).toMatchObject(
      skipped ? { kind: "browser" } : { kind: "server", provider: "kokoro" },
    );
    if (skipped) return;
    FakeAudio.reject = undefined;
    response = audioResponse;
    act(() => result.current.play(turn));
    // The next press retries the same server voice (blocked audio replays from memory).
    await waitFor(() => expect(FakeAudio.instances.at(-1)!.src).toMatch(/^blob:audio-/));
    const calls = speechCalls(fetcher);
    expect(calls).toHaveLength(code === "SPEECH_PLAYBACK_BLOCKED" ? 1 : 2);
    for (const [, init] of calls)
      expect(JSON.parse(String(init.body))).toEqual({ provider: "kokoro" });
  });
  it("voices reviewed safety responses locally even when the adult chose Edge", async () => {
    installSynthesis();
    const fetcher = mockProviders([ready("kokoro"), ready("edge")], audioResponse);
    const safety = { ...turn, content: reviewedSafetyResponses.distress["8-10"] };
    const { result } = renderHook(() => useSpeechOutput("luna", "session-1", "edge"));
    await waitFor(() => expect(result.current.planFor(turn)).toMatchObject({ provider: "edge" }));
    expect(result.current.planFor(safety)).toMatchObject({ provider: "kokoro" });
    act(() => result.current.play(safety));
    await waitFor(() => expect(speechCalls(fetcher)).toHaveLength(1));
    expect(JSON.parse(String(speechCalls(fetcher)[0]![1].body))).toEqual({ provider: "kokoro" });
  });
  it("exposes whether the server voice list has loaded", async () => {
    installSynthesis();
    mockProviders([ready("kokoro")], audioResponse);
    const { result } = renderHook(() => useSpeechOutput("luna", "session-1", "auto"));
    expect(result.current.loaded).toBe(false);
    await waitFor(() => expect(result.current.loaded).toBe(true));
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

describe("server voice list", () => {
  it("re-reads with 2/5/10/30 s backoff until a provider is ready", async () => {
    vi.useFakeTimers();
    let items = [ready("kokoro", { status: "unavailable" })];
    const fetcher = vi.fn(async () => Response.json({ items }));
    vi.stubGlobal("fetch", fetcher);
    const { result } = renderHook(() => useSpeechProviders());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current.loaded).toBe(true);
    for (const [delay, calls] of [
      [2_000, 2],
      [5_000, 3],
      [10_000, 4],
      [30_000, 5],
      [30_000, 6],
    ] as const) {
      await act(() => vi.advanceTimersByTimeAsync(delay - 1));
      expect(fetcher).toHaveBeenCalledTimes(calls - 1);
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(fetcher).toHaveBeenCalledTimes(calls);
    }
    items = [ready("kokoro")];
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(result.current.providers).toEqual(items);
    await act(() => vi.advanceTimersByTimeAsync(120_000));
    expect(fetcher).toHaveBeenCalledTimes(7);
  });
  it("stops retrying on unmount and after an expired session", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async () => Response.json({ items: [] }));
    vi.stubGlobal("fetch", fetcher);
    const { unmount } = renderHook(() => useSpeechProviders());
    await act(() => vi.advanceTimersByTimeAsync(0));
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(120_000));
    expect(fetcher).toHaveBeenCalledTimes(1);
    fetcher.mockImplementation(async () =>
      Response.json({ code: "UNAUTHORIZED" }, { status: 401 }),
    );
    renderHook(() => useSpeechProviders());
    await act(() => vi.advanceTimersByTimeAsync(120_000));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe("speech output controls", () => {
  const output = (loaded: boolean) =>
    ({
      phase: "idle",
      failure: undefined,
      turnId: undefined,
      play: vi.fn(),
      cancel: vi.fn(),
      planFor: () => undefined,
      loaded,
    }) as unknown as ReturnType<typeof useSpeechOutput>;
  it("shows a disabled loading state until the server voice list arrives", () => {
    const { rerender } = render(
      <SpeechOutputControls turn={turn} output={output(false)} disabled={false} />,
    );
    const button = screen.getByRole("button", { name: "Escuchar respuesta" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.textContent).toBe("Cargando voces…");
    expect(screen.queryByText(/no ofrece una voz local/)).toBeNull();
    rerender(<SpeechOutputControls turn={turn} output={output(true)} disabled={false} />);
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.textContent).toBe("Escuchar");
    expect(screen.getByText(/no ofrece una voz local/)).toBeTruthy();
  });
});
