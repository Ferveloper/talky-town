import { MessageCircle } from "lucide-react";
import { missionFor } from "@/lib/adult-progress";

export function SessionTitle({ missionCode }: { missionCode: string | null }) {
  const mission = missionFor(missionCode);
  return mission ? <span lang="en">{mission.title}</span> : <span>Conversación libre</span>;
}

export function SessionIcon({ missionCode }: { missionCode: string | null }) {
  const mission = missionFor(missionCode);
  return (
    <span className="activity-icon" aria-hidden>
      {mission ? mission.icon : <MessageCircle size={22} />}
    </span>
  );
}
