import { Flag } from "lucide-react";
import { TalkyCard } from "@/components/ui/talky";
import { missionsForAge } from "@/lib/adult-progress";

export function MissionsProgress({
  completedMissionCodes,
  age,
}: {
  completedMissionCodes: string[];
  age: number;
}) {
  const available = missionsForAge(age);
  // Only missions the profile can play count, so N never exceeds M.
  const completed = new Set(
    completedMissionCodes.filter((code) => available.some((mission) => mission.code === code)),
  ).size;
  return (
    <TalkyCard className="adult-card missions-progress">
      <h2>
        <Flag size={22} aria-hidden /> Misiones completadas
      </h2>
      <p className="big-count">
        <strong>{completed}</strong> de {available.length}
        <span className="sr-only"> misiones de su edad</span>
      </p>
      <p className="muted">Misiones distintas disponibles para su edad.</p>
    </TalkyCard>
  );
}
