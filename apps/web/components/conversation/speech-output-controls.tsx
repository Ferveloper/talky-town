"use client";
import { useState } from "react";
import { Volume2, Square } from "lucide-react";
import type { TurnResponse } from "@talkytown/shared";
import type { ServerSpeechFailure } from "@/lib/speech/server-synthesis";
import type { useSpeechOutput } from "./use-speech-output";

const failures: Partial<Record<ServerSpeechFailure, string>> = {
  SPEECH_BUSY: "La voz está ocupada. Espera un momento o lee la respuesta.",
  SPEECH_TIMEOUT: "La voz tardó demasiado. Puedes leer o intentarlo de nuevo.",
  SPEECH_PLAYBACK_BLOCKED: "El navegador bloqueó el audio. Pulsa de nuevo para escuchar.",
  SAFETY_REVIEW_REQUIRED: "Esta respuesta necesita revisión de un adulto. No se reproduce.",
};

export function SpeechOutputControls({
  turn,
  output,
  disabled,
}: {
  turn: TurnResponse;
  output: ReturnType<typeof useSpeechOutput>;
  disabled: boolean;
}) {
  const [played, setPlayed] = useState(false);
  const mine = output.turnId === turn.id;
  const active = mine && ["preparing", "speaking"].includes(output.phase);
  const plan = output.planFor(turn);
  // Server voices are still being listed: do not claim that no voice exists yet.
  const loading = !plan && !output.loaded;
  return (
    <div className="speech-output">
      <button
        type="button"
        className="speech-button"
        disabled={disabled || !plan}
        aria-busy={loading || undefined}
        onClick={() => {
          output.play(turn);
          setPlayed(true);
        }}
        aria-label={`${played ? "Volver a escuchar" : "Escuchar"} respuesta`}
      >
        <Volume2 size={18} aria-hidden />
        {mine && output.phase === "preparing"
          ? "Preparando voz…"
          : loading
            ? "Cargando voces…"
            : played
              ? "Volver a escuchar"
              : "Escuchar"}
      </button>
      {active && (
        <button type="button" className="speech-button" onClick={output.cancel}>
          <Square size={18} aria-hidden /> Detener voz
        </button>
      )}
      {plan ? (
        <small className="speech-source">
          Voz: {plan.label}
          {plan.kind === "server" && plan.attribution ? ` · ${plan.attribution}` : ""}
        </small>
      ) : loading ? null : (
        <small>
          El navegador no ofrece una voz local para este idioma. Puedes leer la respuesta.
        </small>
      )}
      {mine && output.phase === "failed" && (
        <small role="status">
          {!output.failure
            ? "No pudimos reproducir la voz. Puedes leer o intentarlo de nuevo."
            : failures[output.failure] ||
              "La voz mejorada falló. Puedes leer o pulsar de nuevo para usar otra voz."}
        </small>
      )}
    </div>
  );
}
