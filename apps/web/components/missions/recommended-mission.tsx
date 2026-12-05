import Link from "next/link";
import type { MissionResponse } from "@talkytown/shared";
import { TalkyCard } from "@/components/ui/talky";
import { MissionSelectorCard } from "./mission-selector-card";

/** First eligible mission the child has not completed yet (server order). */
export function recommendedMission(
  missions: readonly MissionResponse[],
  completedCodes: readonly string[],
): MissionResponse | undefined {
  return missions.find((mission) => !completedCodes.includes(mission.code));
}

export function RecommendedMission({
  missions,
  completedCodes,
  busy,
  onStart,
  missionsHref,
}: {
  missions: readonly MissionResponse[];
  completedCodes: readonly string[];
  busy: boolean;
  onStart: (code: string) => void;
  missionsHref: string;
}) {
  const mission = recommendedMission(missions, completedCodes);
  return (
    <section className="recommended-mission" aria-labelledby="recommended-title">
      <div className="section-title">
        <h2 id="recommended-title">{mission ? "Tu próxima misión" : "Misiones"}</h2>
        <p>Practica inglés a tu ritmo. Las recompensas se guardan al aprender.</p>
      </div>
      {mission ? (
        <MissionSelectorCard
          featured
          mission={mission}
          busy={busy}
          onStart={() => onStart(mission.code)}
        />
      ) : missions.length ? (
        <TalkyCard className="all-missions-done">
          <p>🏆 ¡Has completado todas tus misiones! Puedes repetir la que más te guste.</p>
        </TalkyCard>
      ) : (
        <TalkyCard>
          <p>No hay misiones disponibles para este perfil. Puedes practicar conversación libre.</p>
        </TalkyCard>
      )}
      {missions.length > 0 && (
        <Link className="back-link" href={missionsHref}>
          Ir a una misión →
        </Link>
      )}
    </section>
  );
}
