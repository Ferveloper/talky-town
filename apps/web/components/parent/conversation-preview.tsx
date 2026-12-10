"use client";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { TurnResponse, TurnsResponse } from "@talkytown/shared";
import { ApiError, api, errorText } from "@/lib/api";
import { FallbackStateCard, TalkyCard } from "@/components/ui/talky";

/**
 * The adult reads the child's conversation only on demand: nothing is requested
 * until the block is opened (Phase 11, ADR 0019).
 */
export function ConversationPreview({ sessionId, alias }: { sessionId: string; alias: string }) {
  const panel = useId();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [turns, setTurns] = useState<TurnResponse[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewRequired, setReviewRequired] = useState(false);
  async function fetchPage(cursor: string | null) {
    setBusy(true);
    setError("");
    try {
      const page = await api<TurnsResponse>(
        `/conversations/sessions/${sessionId}/turns?limit=50${
          cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
        }`,
      );
      setTurns((old) => {
        const seen = new Set(old.map((turn) => turn.id));
        return [...old, ...page.items.filter((turn) => !seen.has(turn.id))];
      });
      setNext(page.nextCursor);
    } catch (e) {
      if (e instanceof ApiError && e.detail.code === "SAFETY_REVIEW_REQUIRED") {
        setReviewRequired(true);
        setTurns([]);
        setNext(null);
      } else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function toggle() {
    const opening = !open;
    setOpen(opening);
    if (opening && !started) {
      setStarted(true);
      void fetchPage(null);
    }
  }
  return (
    <TalkyCard className="adult-card conversation-preview">
      <h2>
        <button
          type="button"
          className="disclosure"
          aria-expanded={open}
          aria-controls={panel}
          onClick={toggle}
        >
          <ChevronDown size={20} aria-hidden className={open ? "open" : undefined} />
          Ver conversación
        </button>
      </h2>
      <div id={panel} hidden={!open}>
        <p className="muted">
          Es la conversación del niño con su acompañante. Léela con cuidado y respeta su privacidad.
        </p>
        {reviewRequired ? (
          <p role="status" className="calm-notice">
            Esta conversación necesita revisión de un administrador, así que no se puede mostrar
            aquí.
          </p>
        ) : (
          <>
            {busy && turns.length === 0 && <p role="status">Cargando conversación…</p>}
            {error && (
              <FallbackStateCard text={error} retry={() => void fetchPage(next)} busy={busy} />
            )}
            {started && !busy && !error && turns.length === 0 && (
              <p>Esta conversación todavía no tiene mensajes.</p>
            )}
            {turns.length > 0 && (
              <ol className="adult-transcript" aria-label="Mensajes de la conversación">
                {turns.map((turn) => (
                  <li key={turn.id} className={`bubble ${turn.role}`}>
                    <span className="bubble-author">
                      {turn.role === "child" ? alias : "Acompañante"}
                    </span>
                    <p lang="en">{turn.content}</p>
                    {turn.correction.needed && turn.correction.corrected && (
                      <div className="correction-card">
                        <strong>Corrección</strong>
                        <p lang="en">{turn.correction.corrected}</p>
                        {turn.correction.explanation && (
                          <p lang="en">{turn.correction.explanation}</p>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {next && !error && (
              <button
                type="button"
                className="talky-button secondary"
                disabled={busy}
                onClick={() => void fetchPage(next)}
              >
                {busy ? "Cargando…" : "Cargar más"}
              </button>
            )}
          </>
        )}
      </div>
    </TalkyCard>
  );
}
