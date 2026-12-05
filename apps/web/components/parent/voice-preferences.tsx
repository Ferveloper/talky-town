"use client";
import type { ServerSpeechProvider } from "@talkytown/shared";
import { useAdult } from "@/components/layout/app-shell";
import { TalkyCard } from "@/components/ui/talky";
import type { VoiceSource } from "@/lib/speech/contracts";
import { useSpeechProviders } from "@/lib/speech/use-speech-providers";

const sources: { value: VoiceSource; label: string; provider?: ServerSpeechProvider }[] = [
  { value: "auto", label: "Automática: voz local del servidor si existe, si no la del navegador" },
  { value: "kokoro", label: "Kokoro, procesada en el servidor de TalkyTown", provider: "kokoro" },
  {
    value: "pocket",
    label: "Pocket TTS, procesada en el servidor de TalkyTown",
    provider: "pocket",
  },
  { value: "browser", label: "Solo voces instaladas en este navegador" },
  {
    value: "edge",
    label:
      "Microsoft Edge online (experimental): el texto de las respuestas del acompañante sale del servidor hacia Microsoft",
    provider: "edge",
  },
];

export function VoicePreferences() {
  const { recognitionMode, setRecognitionMode, voiceSource, setVoiceSource } = useAdult();
  const { providers, loaded } = useSpeechProviders();
  const ready = (provider: ServerSpeechProvider) =>
    providers.some((item) => item.provider === provider && item.status === "ready");
  return (
    <TalkyCard>
      <h2>Voz en esta demostración</h2>
      <p>
        Solo local usa un idioma ya instalado cuando el navegador permite verificarlo. Si no está
        disponible, se puede escribir.
      </p>
      <p>
        El servicio de voz del navegador puede enviar audio del micrófono al proveedor del
        navegador. Esta elección informada para la demo no acredita consentimiento parental legal.
        Usa frases ficticias y no compartas datos personales.
      </p>
      <fieldset className="voice-preferences">
        <legend>Procesamiento elegido por un adulto</legend>
        <label>
          <input
            type="radio"
            name="speech-mode"
            checked={recognitionMode !== "browser-service"}
            onChange={() => setRecognitionMode("local-only")}
          />{" "}
          Solo local (predeterminado)
        </label>
        <label>
          <input
            type="radio"
            name="speech-mode"
            checked={recognitionMode === "browser-service"}
            onChange={() => setRecognitionMode("browser-service")}
          />{" "}
          Permitir servicio del navegador; el audio puede salir del dispositivo
        </label>
      </fieldset>
      <fieldset className="voice-preferences">
        <legend>Voz del acompañante</legend>
        {sources.map((source) => {
          const unavailable = Boolean(source.provider && loaded && !ready(source.provider));
          return (
            <label key={source.value}>
              <input
                type="radio"
                name="voice-source"
                checked={voiceSource === source.value}
                disabled={unavailable}
                onChange={() => setVoiceSource(source.value)}
              />{" "}
              {source.label}
              {unavailable && " (no disponible en este servidor)"}
            </label>
          );
        })}
      </fieldset>
      <p>
        Las voces del servidor solo leen respuestas ya guardadas y revisadas por seguridad. El audio
        no se guarda: se mantiene en memoria para volver a escuchar y se borra al salir. Si una voz
        falla, se usa una voz local del navegador o el texto, nunca la opción online sin elegirla.
        El servicio de Microsoft no es oficial y puede dejar de funcionar.
      </p>
      <p>
        Las elecciones viven solo en memoria en esta pestaña. Se borran al recargar, salir o cambiar
        de identidad. No activan el micrófono ni descargan idiomas ni modelos.
      </p>
    </TalkyCard>
  );
}
