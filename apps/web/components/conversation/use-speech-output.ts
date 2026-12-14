"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ServerSpeechProvider, TurnResponse } from "@talkytown/shared";
import { isReviewedSafetyResponse, safetyResponseLocale } from "@talkytown/shared";
import { BrowserSynthesis } from "@/lib/speech/browser-synthesis";
import { ServerSynthesis, type ServerSpeechFailure } from "@/lib/speech/server-synthesis";
import { useSpeechProviders } from "@/lib/speech/use-speech-providers";
import { voicePlan, type VoicePlan } from "@/lib/speech/voice-plan";
import type { OutputPhase, VoiceSource } from "@/lib/speech/contracts";

/**
 * Failures that say the provider itself is broken. Transient ones (busy, timeout, blocked
 * autoplay, expired session, safety review) keep the provider: the next press retries it.
 */
const PROVIDER_FAILURES: ReadonlySet<ServerSpeechFailure> = new Set([
  "SPEECH_PROVIDER_UNAVAILABLE",
  "SPEECH_UPSTREAM_FAILED",
  "SPEECH_FAILED",
]);

export function useSpeechOutput(avatar: string, sessionId: string, source: VoiceSource = "auto") {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [phase, setPhase] = useState<OutputPhase>("loading-voices");
  const [failure, setFailure] = useState<ServerSpeechFailure>();
  const [turnId, setTurnId] = useState<string>();
  const [failed, setFailed] = useState<ReadonlySet<ServerSpeechProvider>>(new Set());
  const { providers, loaded } = useSpeechProviders();
  const browser = useRef<BrowserSynthesis | undefined>(undefined);
  const server = useRef<ServerSynthesis | undefined>(undefined);
  const activeProvider = useRef<ServerSpeechProvider | undefined>(undefined);
  const cancel = useCallback(() => {
    browser.current?.cancel();
    server.current?.cancel();
    setTurnId(undefined);
  }, []);
  const purge = useCallback(() => {
    cancel();
    server.current?.purge();
  }, [cancel]);
  useEffect(() => {
    setFailed(new Set());
  }, [source]);
  useEffect(() => {
    browser.current = new BrowserSynthesis((next) => {
      setFailure(undefined);
      setPhase(next);
    });
    server.current = new ServerSynthesis((next, reason) => {
      setPhase(next);
      setFailure(reason);
      const provider = activeProvider.current;
      // A broken server voice is skipped for this conversation: the next press uses the
      // next local option. It never escalates to a cloud voice.
      if (next === "failed" && provider && reason && PROVIDER_FAILURES.has(reason))
        setFailed((old) => new Set([...old, provider]));
    });
    const synthesis = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    const load = () => {
      try {
        setVoices(synthesis?.getVoices() ?? []);
      } catch {
        setVoices([]);
      }
      setPhase((old) => (old === "loading-voices" ? "idle" : old));
    };
    const visibility = () => {
      if (document.hidden) cancel();
    };
    const timer = setTimeout(load, 3000);
    load();
    synthesis?.addEventListener("voiceschanged", load);
    window.addEventListener("talkytown:session-cleared", purge);
    window.addEventListener("talkytown:auth-expired", purge);
    window.addEventListener("pagehide", purge);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearTimeout(timer);
      browser.current?.dispose();
      server.current?.purge();
      synthesis?.removeEventListener("voiceschanged", load);
      window.removeEventListener("talkytown:session-cleared", purge);
      window.removeEventListener("talkytown:auth-expired", purge);
      window.removeEventListener("pagehide", purge);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [cancel, purge]);
  function planFor(turn: TurnResponse): VoicePlan | undefined {
    return voicePlan({
      source,
      locale: safetyResponseLocale(turn.content) || "en",
      avatar,
      providers,
      failed,
      voices,
      reviewedSafety: isReviewedSafetyResponse(turn.content),
    });
  }
  function play(turn: TurnResponse) {
    if (turn.role !== "avatar" || document.hidden) return;
    const plan = planFor(turn);
    if (!plan) return;
    setTurnId(turn.id);
    setFailure(undefined);
    if (plan.kind === "server") {
      browser.current?.dispose();
      activeProvider.current = plan.provider;
      server.current?.speak(sessionId, turn.id, plan.provider);
    } else {
      server.current?.dispose();
      activeProvider.current = undefined;
      browser.current?.speak(turn.content, plan.voice);
    }
  }
  return { phase, failure, turnId, play, cancel, planFor, loaded };
}
