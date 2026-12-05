import { Check, Circle } from "lucide-react";
import { objectiveIndex, type MissionObjectiveView } from "@talkytown/shared";

export function MissionHeader({
  title,
  icon,
  objectives,
  progress,
}: {
  title: string;
  icon: string;
  objectives: readonly MissionObjectiveView[];
  progress: number;
}) {
  const met = objectiveIndex(progress);
  const current = objectives[met];
  return (
    <section className="mission-header talky-card" aria-label="Tu misión">
      <div className="mission-header-title">
        <span aria-hidden className="mission-header-icon">
          {icon}
        </span>
        <h2 lang="en">{title}</h2>
        <strong className="mission-percent">{progress}%</strong>
      </div>
      <label htmlFor="mission-progress" className="sr-only">
        Progreso de la misión
      </label>
      <progress id="mission-progress" value={progress} max={100} />
      {current ? (
        <p className="mission-current" data-testid="mission-current">
          <strong>Ahora: {current.label}</strong>
          <span lang="en">
            Prueba: <q>{current.hint}</q>
          </span>
        </p>
      ) : (
        <p className="mission-current">
          <strong>¡Has cumplido todos los objetivos!</strong>
        </p>
      )}
      <ol className="mission-checklist" aria-label="Objetivos de la misión">
        {objectives.map((objective, index) => {
          const done = index < met;
          return (
            <li
              key={objective.key}
              className={done ? "done" : index === met ? "current" : undefined}
              aria-current={index === met ? "step" : undefined}
            >
              {done ? <Check size={18} aria-hidden /> : <Circle size={18} aria-hidden />}
              {objective.label}
              <span className="sr-only">{done ? " (cumplido)" : " (pendiente)"}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
