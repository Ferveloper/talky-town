"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import Link from "next/link";
import { BookOpen, ShieldCheck, Sparkles, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import type { AdultIdentity, DemoAuthMode } from "@talkytown/shared";
import { api, errorText } from "@/lib/api";
import { clearBrowserSession } from "@/lib/pending";
import { AvatarDisplay, FallbackStateCard, TalkyCard } from "@/components/ui/talky";
export function LandingScreen() {
  return (
    <>
      <header className="site-header">
        <Link className="brand" href="/">
          <BookOpen aria-hidden />
          TalkyTown
        </Link>
        <nav>
          <Link href="/safety">Uso seguro</Link>
          <Link className="talky-button small" href="/login">
            Entrar
          </Link>
        </nav>
      </header>
      <main id="main-content">
        <section className="landing-hero">
          <div>
            <span className="demo-pill">Una aventura para aprender inglés</span>
            <h1>
              Pequeñas palabras.
              <br />
              <em>Grandes aventuras.</em>
            </h1>
            <p>
              Explora, conversa y descubre nuevas palabras con un acompañante amigable. Para
              exploradores de 5 a 12 años.
            </p>
            <Link className="talky-button" href="/login">
              Probar la demo <ArrowRight aria-hidden />
            </Link>
            <p className="hero-note">
              <ShieldCheck size={20} aria-hidden />
              Acceso preparado por un adulto
            </p>
          </div>
          <div className="landing-avatar">
            <span className="floating-star star-one" aria-hidden>
              ✦
            </span>
            <AvatarDisplay code="luna" />
            <span className="floating-star star-two" aria-hidden>
              ✦
            </span>
            <span className="hello-bubble" lang="en">
              Hello, explorer! 👋
            </span>
          </div>
        </section>
        <section className="page-container">
          <div className="card-grid">
            <TalkyCard>
              <Sparkles aria-hidden />
              <h2>Misiones a tu ritmo</h2>
              <p>Animales, saludos, helados y viajes al espacio.</p>
            </TalkyCard>
            <TalkyCard>
              <BookOpen aria-hidden />
              <h2>Aprender conversando</h2>
              <p>Practica por escrito y recibe ayuda amable.</p>
            </TalkyCard>
            <TalkyCard>
              <ShieldCheck aria-hidden />
              <h2>Una demo acompañada</h2>
              <p>Perfiles ficticios y configuración supervisada por un adulto.</p>
            </TalkyCard>
          </div>
          <p className="demo-notice">
            Proyecto de fin de máster · Demostración compartida. Los perfiles y sus datos son
            visibles para otros visitantes de la demo.
          </p>
        </section>
      </main>
      <footer>
        <Link href="/safety">Guía de uso seguro</Link> · TalkyTown
      </footer>
    </>
  );
}
export function LoginScreen({ mode = "open" }: { mode?: DemoAuthMode }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  useEffect(() => {
    clearBrowserSession();
  }, []);
  async function login(event?: FormEvent) {
    event?.preventDefault();
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    clearBrowserSession();
    try {
      if (mode === "password")
        await api<{ user: AdultIdentity }>("/auth/demo", "POST", { email: email.trim(), password });
      else await api<{ user: AdultIdentity }>("/auth/demo", "POST");
      router.replace("/profiles");
      router.refresh();
    } catch (e) {
      setError(errorText(e));
      setPassword("");
      guard.current = false;
      setBusy(false);
    }
  }
  return (
    <main id="main-content" className="page-container narrow login-page">
      <Link className="brand" href="/">
        <BookOpen aria-hidden />
        TalkyTown
      </Link>
      <AvatarDisplay code="luna" compact />
      <h1>Entra a la aventura</h1>
      <p>Un adulto debe preparar y acompañar esta demostración.</p>
      <TalkyCard>
        <h2>Demostración TFM</h2>
        <p>
          Esta cuenta de adulto es compartida. Todos sus visitantes pueden ver los mismos perfiles y
          progreso. Usa solamente aliases y datos ficticios.
        </p>
        <p>
          Entrar conserva el proveedor seleccionado. Un adulto puede cambiarlo explícitamente para
          las conversaciones nuevas.
        </p>
        {mode === "password" ? (
          <form className="form-stack" onSubmit={login}>
            <p>
              Esta demostración es privada. Escribe el correo y la contraseña que te compartieron.
            </p>
            <label>
              Correo
              <input
                type="email"
                name="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label>
              Contraseña
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button className="talky-button" type="submit" disabled={busy}>
              {busy ? "Entrando…" : "Entrar en la demo"}
            </button>
          </form>
        ) : (
          <button className="talky-button" onClick={() => void login()} disabled={busy}>
            {busy ? "Entrando…" : "Entrar en la demo"}
          </button>
        )}
      </TalkyCard>
      {error && <FallbackStateCard text={error} />}
      <Link href="/safety" className="back-link">
        Lee la guía de uso seguro
      </Link>
    </main>
  );
}
export function SafetyScreen() {
  return (
    <main id="main-content" className="page-container narrow">
      <Link className="brand" href="/">
        <BookOpen aria-hidden />
        TalkyTown
      </Link>
      <h1>Una aventura acompañada</h1>
      <TalkyCard>
        <h2>Para pequeños exploradores</h2>
        <p>
          Usa un alias inventado. Habla de animales, juegos y aventuras. No compartas tu nombre
          completo, dirección, teléfono, colegio, ubicación ni datos privados de tu familia.
        </p>
        <p>
          Si algo te preocupa, habla con un adulto de confianza. Puedes terminar una conversación
          cuando quieras.
        </p>
      </TalkyCard>
      <TalkyCard>
        <h2>Para adultos</h2>
        <p>
          TalkyTown es una demostración educativa con perfiles ficticios y cuenta compartida. No
          ofrece privacidad entre visitantes ni supervisión humana automática. Las respuestas de IA
          pueden equivocarse.
        </p>
        <p>
          Las solicitudes no adecuadas se redirigen. Un historial que requiera revisión puede
          ocultarse hasta la recuperación administrativa. No se envían notificaciones automáticas a
          padres.
        </p>
        <p>
          La demo funciona sin claves con Mock. Los proveedores reales se configuran en el servidor
          y se prueban solo mediante una acción explícita de adulto.
        </p>
        <p>
          Antes de abrir la demo al público sin restricciones deben aislarse las cuentas de
          visitantes o restringirse el acceso.
        </p>
        <h3>Micrófono y voz</h3>
        <p>
          El micrófono se activa con un botón y escucha como máximo 30 segundos. La opción
          predeterminada solo usa reconocimiento local verificable con el idioma instalado. No se
          descargan idiomas ni se cambia a un servicio remoto automáticamente.
        </p>
        <p>
          Un adulto puede elegir el servicio del navegador para esta pestaña; el audio puede salir
          del dispositivo y procesarse por su proveedor. Es una elección informada para la demo, no
          una acreditación de consentimiento parental legal. Se olvida al recargar, salir o cambiar
          de identidad.
        </p>
        <p>
          TalkyTown no guarda grabaciones. La transcripción sin confirmar vive solo en memoria. El
          texto revisado, confirmado y enviado se trata como un mensaje normal: puede guardarse en
          el servidor y, si queda pendiente, durante un máximo de 15 minutos en sessionStorage.
          Nunca se guardan historiales completos en el navegador.
        </p>
        <p>
          Las respuestas se escuchan solo al pulsar reproducir, con voces locales disponibles. Si
          falta una voz adecuada en inglés o español, puedes leer. El reconocimiento puede cambiar
          palabras y no evalúa pronunciación. Esta demo no es un sistema certificado de tratamiento
          de audio infantil.
        </p>
      </TalkyCard>
      <Link className="talky-button" href="/login">
        Entrar en la demo
      </Link>
    </main>
  );
}
