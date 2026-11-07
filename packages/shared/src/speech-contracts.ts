/** Server-side avatar voices (Phase 9 Level 2). Browser voices stay a client-only option. */
export const serverSpeechProviders = ["kokoro", "pocket", "edge"] as const;
export type ServerSpeechProvider = (typeof serverSpeechProviders)[number];
/** local: TalkyTown host. cloud: reply text leaves the host (needs an informed adult choice). */
export type SpeechProcessing = "local" | "cloud";
export type SpeechProviderInfo = {
  provider: ServerSpeechProvider;
  processing: SpeechProcessing;
  status: "ready" | "unavailable";
  locales: ("en" | "es")[];
  attribution: string | null;
};
export type SpeechProvidersResponse = { items: SpeechProviderInfo[] };
export type SynthesizeSpeechRequest = { provider: ServerSpeechProvider };
