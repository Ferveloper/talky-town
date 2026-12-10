import Link from "next/link";
import { History } from "lucide-react";
import type { SessionStatus } from "@talkytown/shared";
import { TalkyCard } from "@/components/ui/talky";
import { relativeDay } from "@/lib/adult-progress";
import { SessionIcon, SessionTitle } from "./session-labels";

export type ActivityItem = {
  id: string;
  missionCode: string | null;
  status: SessionStatus;
  startedAt: string;
};

export function RecentActivity({
  profileId,
  items,
  now,
}: {
  profileId: string;
  items: ActivityItem[];
  now?: Date;
}) {
  return (
    <TalkyCard className="adult-card recent-activity">
      <h2>
        <History size={22} aria-hidden /> Actividad reciente
      </h2>
      {items.length === 0 ? (
        <p>Aún no hay actividad. Las sesiones aparecerán aquí.</p>
      ) : (
        <ul className="activity-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/adult/profiles/${profileId}/sessions/${item.id}`}>
                <SessionIcon missionCode={item.missionCode} />
                <span className="activity-title">
                  <SessionTitle missionCode={item.missionCode} />
                  {item.status === "active" && <small>En curso</small>}
                </span>
                <span className="activity-date">{relativeDay(item.startedAt, now)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link className="talky-button secondary small" href={`/adult/profiles/${profileId}/sessions`}>
        Ver todas las sesiones
      </Link>
    </TalkyCard>
  );
}
