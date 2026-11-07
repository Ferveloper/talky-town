"use client";
import { createContext, useContext, useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, LogOut, ShieldCheck, Users } from "lucide-react";
import type { AdultIdentity } from "@talkytown/shared";
import { api, errorText } from "@/lib/api";
import { clearBrowserSession, sweepPending } from "@/lib/pending";
import type { RecognitionMode, VoiceSource } from "@/lib/speech/contracts";
type AppState = {
  adult: AdultIdentity;
  vocabulary: Map<string, string[]>;
  recognitionMode: RecognitionMode;
  setRecognitionMode: (mode: RecognitionMode) => void;
  voiceSource: VoiceSource;
  setVoiceSource: (source: VoiceSource) => void;
};
const Context = createContext<AppState | null>(null);
export function useAdult() {
  const context = useContext(Context);
  if (!context) throw new Error("Missing authenticated layout");
  return context;
}
export function AppShell({ adult, children }: { adult: AdultIdentity; children: React.ReactNode }) {
  const router = useRouter();
  const vocabulary = useRef(new Map<string, string[]>()).current;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [speechChoice, setSpeechChoice] = useState<{ owner: string; mode: RecognitionMode }>();
  const recognitionMode = speechChoice?.owner === adult.id ? speechChoice.mode : "local-only";
  const setRecognitionMode = (mode: RecognitionMode) => setSpeechChoice({ owner: adult.id, mode });
  // Same isolation as recognition: memory only, per authenticated identity, cleared on exit.
  const [voiceChoice, setVoiceChoice] = useState<{ owner: string; source: VoiceSource }>();
  const voiceSource = voiceChoice?.owner === adult.id ? voiceChoice.source : "auto";
  const setVoiceSource = (source: VoiceSource) => setVoiceChoice({ owner: adult.id, source });
  useEffect(() => {
    try {
      sweepPending(sessionStorage, Date.now(), adult.id);
    } catch {
      /* Storage unavailable. */
    }
    vocabulary.clear();
    setSpeechChoice(undefined);
    setVoiceChoice(undefined);
  }, [adult.id, vocabulary]);
  useEffect(() => {
    const clear = () => {
      vocabulary.clear();
      setSpeechChoice(undefined);
      setVoiceChoice(undefined);
    };
    window.addEventListener("talkytown:auth-expired", clear);
    window.addEventListener("talkytown:session-cleared", clear);
    return () => {
      window.removeEventListener("talkytown:auth-expired", clear);
      window.removeEventListener("talkytown:session-cleared", clear);
    };
  }, [vocabulary]);
  async function logout() {
    setBusy(true);
    clearBrowserSession();
    vocabulary.clear();
    try {
      await api("/auth/logout", "POST");
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setError(errorText(error));
      setBusy(false);
    }
  }
  return (
    <Context.Provider
      value={{
        adult,
        vocabulary,
        recognitionMode,
        setRecognitionMode,
        voiceSource,
        setVoiceSource,
      }}
    >
      <header className="site-header">
        <Link className="brand" href="/profiles">
          <BookOpen aria-hidden />
          TalkyTown<span className="demo-pill">Demo TFM</span>
        </Link>
        <nav aria-label="Navegación principal">
          <Link href="/profiles" aria-label="Perfiles">
            <Users size={20} aria-hidden />
            <span>Perfiles</span>
          </Link>
          <Link href="/adult" aria-label="Adultos">
            <ShieldCheck size={20} aria-hidden />
            <span>Adultos</span>
          </Link>
          <button
            className="nav-button"
            onClick={logout}
            disabled={busy}
            aria-label="Salir de la demostración"
          >
            <LogOut size={20} aria-hidden />
            <span>Salir</span>
          </button>
        </nav>
      </header>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <main id="main-content" className="page-container">
        {children}
      </main>
      <footer>
        Demostración compartida con datos ficticios · <Link href="/safety">Uso seguro</Link>
      </footer>
    </Context.Provider>
  );
}
