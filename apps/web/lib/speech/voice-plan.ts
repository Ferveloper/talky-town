import type { ServerSpeechProvider, SpeechProviderInfo } from "@talkytown/shared";
import type { VoiceSource } from "./contracts";
import { selectVoice } from "./voice-selection";

export type VoicePlan =
  | { kind: "server"; provider: ServerSpeechProvider; label: string; attribution: string | null }
  | { kind: "browser"; voice: SpeechSynthesisVoice; label: string };

const names: Record<ServerSpeechProvider, string> = {
  kokoro: "Kokoro (servidor local)",
  pocket: "Pocket TTS (servidor local)",
  edge: "Microsoft Edge online",
};
/** Automatic order: local server models only. Cloud voices are never chosen automatically. */
const automatic: ServerSpeechProvider[] = ["kokoro", "pocket"];

/**
 * Chain: chosen voice → installed local browser voice → readable text (undefined).
 * Unavailable or failed server voices fall back to local browser voices, never to the cloud,
 * and a missing Spanish voice never selects an English one. Reviewed safety responses never
 * use the cloud voice: an adult's Edge choice becomes the automatic local order for them.
 */
export function voicePlan(options: {
  source: VoiceSource;
  locale: "en" | "es";
  avatar: string;
  providers: SpeechProviderInfo[];
  failed: ReadonlySet<ServerSpeechProvider>;
  voices: SpeechSynthesisVoice[];
  /** The turn is a reviewed safety template (`isReviewedSafetyResponse`). */
  reviewedSafety?: boolean;
}): VoicePlan | undefined {
  const { locale, providers, failed } = options;
  const source = options.reviewedSafety && options.source === "edge" ? "auto" : options.source;
  const usable = (provider: ServerSpeechProvider) => {
    const info = providers.find((item) => item.provider === provider);
    return info?.status === "ready" && info.locales.includes(locale) && !failed.has(provider)
      ? info
      : undefined;
  };
  const candidates: ServerSpeechProvider[] =
    source === "auto" ? automatic : source === "browser" ? [] : [source];
  for (const provider of candidates) {
    const info = usable(provider);
    if (info)
      return { kind: "server", provider, label: names[provider], attribution: info.attribution };
  }
  const voice = selectVoice(options.voices, locale, options.avatar);
  return voice ? { kind: "browser", voice, label: "voz local del navegador" } : undefined;
}
