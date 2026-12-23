// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BrowserRecognition } from "../lib/speech/browser-recognition";
import { BrowserSynthesis } from "../lib/speech/browser-synthesis";
import { CAPTURE_MS } from "../lib/speech/contracts";
import {
  FakeRecognition,
  type FakeUtterance,
  installRecognition,
  installSynthesis,
  localVoices,
  runningRecognition,
} from "./speech-fakes";

beforeEach(() => {
  vi.useFakeTimers();
  installRecognition();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "SpeechRecognition");
  Reflect.deleteProperty(window, "speechSynthesis");
  Reflect.deleteProperty(globalThis, "SpeechSynthesisUtterance");
});

describe("browser recognition failures always leave the text path open", () => {
  function recognition(mode: "local-only" | "browser-service" = "local-only") {
    const callbacks = { phase: vi.fn(), transcript: vi.fn(), error: vi.fn() };
    return { adapter: new BrowserRecognition(mode, "en-US", callbacks), callbacks };
  }
  const lastPhase = (callbacks: { phase: ReturnType<typeof vi.fn> }) =>
    callbacks.phase.mock.calls.at(-1)?.[0];

  it("fails when the browser has no recognition", () => {
    Reflect.deleteProperty(window, "SpeechRecognition");
    const { adapter, callbacks } = recognition();
    adapter.start();
    expect(callbacks.error).toHaveBeenCalledWith(expect.stringContaining("Puedes escribir"));
    expect(lastPhase(callbacks)).toBe("failed");
  });

  it("never starts the remote service when local processing is missing or refused", () => {
    class NoLocal extends FakeRecognition {
      constructor() {
        super();
        Reflect.deleteProperty(this, "processLocally");
      }
    }
    class RefusesLocal extends FakeRecognition {
      constructor() {
        super();
        Object.defineProperty(this, "processLocally", { get: () => false, set: () => undefined });
      }
    }
    for (const value of [NoLocal, RefusesLocal]) {
      Object.defineProperty(window, "SpeechRecognition", { value, configurable: true });
      const { adapter, callbacks } = recognition();
      adapter.start();
      expect(callbacks.error).toHaveBeenCalledWith(expect.stringContaining("voz local"));
      expect(lastPhase(callbacks)).toBe("failed");
    }
    expect(FakeRecognition.instances.every((instance) => !instance.starts)).toBe(true);
  });

  it("uses the browser service only when an adult chose it", () => {
    const { adapter } = recognition("browser-service");
    adapter.start();
    expect(runningRecognition().processLocally).toBe(false);
    adapter.dispose();
  });

  it("reports a microphone that cannot be opened or stopped", () => {
    const opening = recognition();
    vi.spyOn(FakeRecognition.prototype, "start").mockImplementationOnce(() => {
      throw new Error("InvalidStateError");
    });
    opening.adapter.start();
    expect(opening.callbacks.error).toHaveBeenCalledWith(
      "No pudimos abrir el micrófono. Puedes seguir escribiendo.",
    );

    const stopping = recognition();
    stopping.adapter.start();
    runningRecognition().onstart?.();
    vi.spyOn(FakeRecognition.prototype, "stop").mockImplementationOnce(() => {
      throw new Error("InvalidStateError");
    });
    stopping.adapter.stop();
    expect(stopping.callbacks.error).toHaveBeenCalledWith(
      "No pudimos terminar la transcripción. Puedes escribir.",
    );
    expect(lastPhase(stopping.callbacks)).toBe("failed");
  });

  it("refuses a transcript over 2000 characters", () => {
    const { adapter, callbacks } = recognition();
    adapter.start();
    const engine = runningRecognition();
    engine.onstart?.();
    engine.result("a".repeat(2001));
    expect(callbacks.error).toHaveBeenCalledWith("Prueba una frase más corta. Puedes escribirla.");
    expect(callbacks.transcript).not.toHaveBeenCalled();
  });

  it.each([
    ["service-not-allowed", "no tiene permiso"],
    ["no-speech", "No se oyó una frase"],
    ["network", "No pudimos reconocer la voz"],
  ])("explains %s in child-friendly words", (error, message) => {
    const { adapter, callbacks } = recognition();
    adapter.start();
    runningRecognition().onerror?.({ error });
    expect(callbacks.error).toHaveBeenCalledWith(expect.stringContaining(message));
    expect(callbacks.error).not.toHaveBeenCalledWith(expect.stringContaining(error));
  });

  it("ignores engine events that arrive after it was discarded", () => {
    const { adapter, callbacks } = recognition();
    adapter.start();
    const { onstart, onresult, onerror, onend } = runningRecognition();
    adapter.abort();
    expect(lastPhase(callbacks)).toBe("cancelled");
    const phases = callbacks.phase.mock.calls.length;
    onstart?.();
    onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "late" } }] });
    onerror?.({ error: "network" });
    onend?.();
    vi.advanceTimersByTime(CAPTURE_MS * 2);
    expect(callbacks.phase).toHaveBeenCalledTimes(phases);
    expect(callbacks.transcript).not.toHaveBeenCalled();
    expect(callbacks.error).not.toHaveBeenCalled();
  });

  it("still releases the microphone when the engine had already ended", () => {
    const { adapter, callbacks } = recognition();
    adapter.start();
    vi.spyOn(FakeRecognition.prototype, "abort").mockImplementationOnce(() => {
      throw new Error("InvalidStateError");
    });
    expect(() => adapter.abort()).not.toThrow();
    expect(lastPhase(callbacks)).toBe("cancelled");
  });
});

describe("browser synthesis", () => {
  const [voice] = localVoices as [SpeechSynthesisVoice];
  function synthesis() {
    const engine = installSynthesis();
    const state = vi.fn();
    return { engine, state, adapter: new BrowserSynthesis(state) };
  }

  it("refuses empty text, long text and voices that leave the device", () => {
    const { engine, state, adapter } = synthesis();
    adapter.speak("  ", voice);
    adapter.speak("a".repeat(2001), voice);
    adapter.speak("Hello", { ...voice, localService: false });
    expect(state.mock.calls).toEqual([["failed"], ["failed"], ["failed"]]);
    expect(engine.utterances).toHaveLength(0);
  });

  it("speaks to the end, then ignores late events", () => {
    const { engine, state, adapter } = synthesis();
    adapter.speak("Hello", voice);
    const utterance = engine.utterances[0] as FakeUtterance;
    const { onstart, onend, onerror } = utterance;
    onstart?.();
    onend?.();
    expect(state.mock.calls.flat()).toEqual(["preparing", "speaking", "ended"]);
    onstart?.();
    onend?.();
    onerror?.();
    vi.runAllTimers();
    expect(state).toHaveBeenCalledTimes(3);
  });

  it("fails on an engine error, on a voice that never ends and on a broken engine", () => {
    const { engine, state, adapter } = synthesis();
    adapter.speak("One", voice);
    engine.utterances[0]?.onerror?.();
    expect(state).toHaveBeenLastCalledWith("failed");

    adapter.speak("Two", voice);
    engine.utterances[1]?.onstart?.();
    expect(state).toHaveBeenLastCalledWith("speaking");
    vi.advanceTimersByTime(180_000);
    expect(state).toHaveBeenLastCalledWith("failed");

    engine.speak = () => {
      throw new Error("synthesis-unavailable");
    };
    engine.cancel = () => {
      throw new Error("synthesis-unavailable");
    };
    state.mockClear();
    adapter.speak("Three", voice);
    expect(state).toHaveBeenLastCalledWith("failed");
  });
});
