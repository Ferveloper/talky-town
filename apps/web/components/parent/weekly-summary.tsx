import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import type { LearningReportWeek } from "@talkytown/shared";
import { TalkyCard } from "@/components/ui/talky";
import { plural, weekRangeLabel, weekdayNames } from "@/lib/adult-progress";

export function WeeklySummary({
  week,
  busy = false,
  onNavigate,
}: {
  week: LearningReportWeek;
  busy?: boolean;
  onNavigate: (weekStart: string) => void;
}) {
  const practiced = week.practiceDays.filter(Boolean).length;
  return (
    <TalkyCard className="adult-card weekly-summary">
      <div className="row between wrap">
        <div>
          <h2>Resumen semanal</h2>
          <p className="muted" aria-live="polite">
            Semana del {weekRangeLabel(week.weekStart)}
          </p>
        </div>
        <div className="week-nav" role="group" aria-label="Cambiar de semana">
          <button
            type="button"
            className="talky-button secondary small"
            disabled={busy}
            onClick={() => onNavigate(week.previousWeekStart)}
          >
            <ChevronLeft size={18} aria-hidden />
            Semana anterior
          </button>
          <button
            type="button"
            className="talky-button secondary small"
            disabled={busy || week.nextWeekStart === null}
            onClick={() => week.nextWeekStart && onNavigate(week.nextWeekStart)}
          >
            Semana siguiente
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
      </div>
      <ol className="practice-days" aria-label="Días de práctica de la semana">
        {weekdayNames.map((name, index) => {
          const done = Boolean(week.practiceDays[index]);
          return (
            <li key={name} className={done ? "practiced" : undefined}>
              <span className="practice-dot" aria-hidden>
                {done && <Check size={16} />}
              </span>
              <span aria-hidden>{name.slice(0, 3)}</span>
              <span className="sr-only">
                {name}: {done ? "practicó" : "sin práctica"}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="muted">
        {practiced === 0
          ? "No hubo práctica esta semana. Volver a empezar siempre es posible."
          : `Practicó ${plural(practiced, "día", "días")} de 7.`}
      </p>
      <dl className="week-stats">
        <div>
          <dt>Sesiones</dt>
          <dd>{week.sessions}</dd>
        </div>
        <div>
          <dt>XP</dt>
          <dd>{week.xp}</dd>
        </div>
        <div>
          <dt>Misiones</dt>
          <dd>{week.missionsCompleted}</dd>
        </div>
        <div>
          <dt>Palabras nuevas</dt>
          <dd>{week.newWordCount}</dd>
        </div>
      </dl>
      {week.newWords.length > 0 && (
        <div>
          <h3>Palabras nuevas de la semana</h3>
          <div className="word-list">
            {week.newWords.map((word) => (
              <span lang="en" key={word}>
                {word}
              </span>
            ))}
            {week.newWordCount > week.newWords.length && (
              <span className="more">+{week.newWordCount - week.newWords.length} más</span>
            )}
          </div>
        </div>
      )}
    </TalkyCard>
  );
}
