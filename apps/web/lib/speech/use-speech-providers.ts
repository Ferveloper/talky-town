"use client";
import { useEffect, useState } from "react";
import type { SpeechProviderInfo, SpeechProvidersResponse } from "@talkytown/shared";
import { api, ApiError } from "@/lib/api";

/** Retry delays while no server voice is ready (sidecar still loading models); then every 30 s. */
export const PROVIDER_RETRY_MS = [2_000, 5_000, 10_000, 30_000] as const;

/**
 * Read-only list of server voices; failures simply mean "no server voices". `loaded` turns
 * true after the first answer. While no provider is ready the list is re-read with backoff,
 * so a sidecar that finishes loading after the page opened is picked up; it stops on unmount,
 * once a provider is ready, or when the adult session expires.
 */
export function useSpeechProviders() {
  const [providers, setProviders] = useState<SpeechProviderInfo[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = (retry: number) => {
      api<SpeechProvidersResponse>("/speech/providers")
        .then((result) => ({ items: Array.isArray(result.items) ? result.items : [], stop: false }))
        .catch((error: unknown) => ({
          items: [] as SpeechProviderInfo[],
          stop: error instanceof ApiError && error.status === 401,
        }))
        .then(({ items, stop }) => {
          if (!active) return;
          setProviders(items);
          setLoaded(true);
          if (stop || items.some((item) => item.status === "ready")) return;
          const delay = PROVIDER_RETRY_MS[Math.min(retry, PROVIDER_RETRY_MS.length - 1)];
          timer = setTimeout(() => attempt(retry + 1), delay);
        });
    };
    attempt(0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  return { providers, loaded };
}
