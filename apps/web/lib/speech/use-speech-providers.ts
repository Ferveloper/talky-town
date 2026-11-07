"use client";
import { useEffect, useState } from "react";
import type { SpeechProviderInfo, SpeechProvidersResponse } from "@talkytown/shared";
import { api } from "@/lib/api";

/** Read-only list of server voices; failures simply mean "no server voices". */
export function useSpeechProviders() {
  const [providers, setProviders] = useState<SpeechProviderInfo[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    api<SpeechProvidersResponse>("/speech/providers")
      .then((result) => {
        if (active) setProviders(Array.isArray(result.items) ? result.items : []);
      })
      .catch(() => {
        if (active) setProviders([]);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);
  return { providers, loaded };
}
