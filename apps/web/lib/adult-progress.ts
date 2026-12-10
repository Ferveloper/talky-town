import { findMissionDefinition, missionCatalog, type LearningLevel } from "@talkytown/shared";

const TIME_ZONE = "Europe/Madrid";

export const learningLevelLabels: Record<LearningLevel, string> = {
  starter: "Primeros pasos",
  explorer: "Explorador",
  hero: "Héroe",
};

export const weekdayNames = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
] as const;

/** Calendar date (YYYY-MM-DD) of an instant in the practice timezone. */
function madridDate(value: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

/** «Hoy», «Ayer» or «Hace N días», counted in Europe/Madrid calendar days. */
export function relativeDay(iso: string, now: Date = new Date()) {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const days = Math.round(
    (Date.parse(madridDate(now)) - Date.parse(madridDate(then))) / 86_400_000,
  );
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  if (days < 30) return `Hace ${days} días`;
  return then.toLocaleDateString("es-ES", { timeZone: TIME_ZONE, dateStyle: "medium" });
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-ES", {
    timeZone: TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * «Ayer · 9 dic 2026, 18:00». Past 30 days `relativeDay` already returns the date,
 * so only the full date and time is shown to avoid repeating it.
 */
export function sessionWhen(iso: string, now: Date = new Date()) {
  const day = relativeDay(iso, now);
  const full = formatDateTime(iso);
  return /^(Hoy|Ayer|Hace )/.test(day) ? `${day} · ${full}` : full;
}

/** «7 – 13 dic 2026» for a Monday given as YYYY-MM-DD. */
export function weekRangeLabel(weekStart: string) {
  const start = new Date(`${weekStart}T12:00:00Z`);
  const end = new Date(start.getTime() + 6 * 86_400_000);
  const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString("es-ES", { timeZone: "UTC", ...options });
  return `${format(start, { day: "numeric", month: "short" })} – ${format(end, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
}

/** Catalogue mission for a session, or undefined for free conversation. */
export function missionFor(code: string | null | undefined) {
  return code ? findMissionDefinition(code) : undefined;
}

/** Missions the profile can play: the same age window the API uses. */
export function missionsForAge(age: number) {
  return missionCatalog.filter((mission) => mission.minAge <= age && age <= mission.maxAge);
}

export function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}
