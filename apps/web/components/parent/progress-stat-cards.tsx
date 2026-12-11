import { CheckCircle2, Compass, Flame, Star } from "lucide-react";
import type { ProgressResponse } from "@talkytown/shared";
import { StreakBadge, XpProgressBar } from "@/components/ui/talky";
import { learningLevelLabels, plural } from "@/lib/adult-progress";

export function ProgressStatCards({ progress }: { progress: ProgressResponse }) {
  return (
    <section aria-label="Resumen del progreso" className="adult-section">
      <div className="stats-grid adult-stats">
        <div className="stat">
          <CheckCircle2 aria-hidden />
          <strong>{progress.completedSessions}</strong>
          Sesiones completadas
        </div>
        <div className="stat">
          <Star aria-hidden />
          <strong>{progress.xpTotal}</strong>
          XP total
        </div>
        <div className="stat">
          <Compass aria-hidden />
          <strong>{learningLevelLabels[progress.learningLevel]}</strong>
          Nivel de inglés
          <small>Nivel de juego {progress.gamificationLevel}</small>
        </div>
        <div className="stat">
          <Flame aria-hidden />
          <strong>{plural(progress.streakDays, "día", "días")}</strong>
          Racha
          <small>Días de práctica en Madrid</small>
        </div>
      </div>
      <div className="talky-card adult-level">
        <XpProgressBar progress={progress} />
        <StreakBadge days={progress.streakDays} />
      </div>
    </section>
  );
}
