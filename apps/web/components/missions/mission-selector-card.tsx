import { CheckCircle2, Sparkles, Star } from "lucide-react";
import type { MissionResponse } from "@talkytown/shared";
import { TalkyButton, TalkyCard } from "@/components/ui/talky";

export function DifficultyStars({ difficulty }: { difficulty: 1 | 2 | 3 }) {
  return (
    <span className="difficulty-stars" role="img" aria-label={`Dificultad: ${difficulty} de 3`}>
      {[1, 2, 3].map((star) => (
        <Star
          key={star}
          size={20}
          aria-hidden
          className={star <= difficulty ? "star-on" : "star-off"}
        />
      ))}
    </span>
  );
}

export function MissionSelectorCard({
  mission,
  onStart,
  busy,
  completed = false,
  featured = false,
}: {
  mission: MissionResponse;
  onStart: () => void;
  busy: boolean;
  completed?: boolean;
  featured?: boolean;
}) {
  return (
    <TalkyCard className={featured ? "mission-card featured" : "mission-card"}>
      <div className="mission-card-top">
        <span className="mission-art" aria-hidden>
          {mission.icon}
        </span>
        <span className="xp-chip">
          <Sparkles size={16} aria-hidden />+{mission.estimatedXp} XP
          <span className="sr-only"> al completar la misión</span>
        </span>
      </div>
      <h2 lang="en">{mission.title}</h2>
      <p lang="en">{mission.description}</p>
      <div className="mission-meta">
        <span className="age-chip">
          {mission.minAge}–{mission.maxAge} años
        </span>
        <DifficultyStars difficulty={mission.difficulty} />
        {completed && (
          <span className="mission-done">
            <CheckCircle2 size={18} aria-hidden />
            Completada
          </span>
        )}
      </div>
      <TalkyButton onClick={onStart} disabled={busy}>
        Empezar {mission.title}
      </TalkyButton>
    </TalkyCard>
  );
}
