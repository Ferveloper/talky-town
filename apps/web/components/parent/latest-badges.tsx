import type { BadgeAward, ProgressResponse } from "@talkytown/shared";
import { BadgeIcon, TalkyCard } from "@/components/ui/talky";
import { relativeDay } from "@/lib/adult-progress";

export function LatestBadges({
  badges,
  catalog,
  now,
}: {
  badges: BadgeAward[];
  catalog: ProgressResponse["badgeCatalog"];
  now?: Date;
}) {
  const latest = badges.slice(0, 3);
  return (
    <TalkyCard className="adult-card latest-badges">
      <h2>Últimas insignias</h2>
      {latest.length === 0 ? (
        <p>Aún no hay insignias. Llegarán con la práctica.</p>
      ) : (
        <ul className="latest-badge-list">
          {latest.map((badge) => (
            <li key={badge.code}>
              <span className="new-badge-icon">
                <BadgeIcon
                  icon={catalog.find((entry) => entry.code === badge.code)?.icon ?? ""}
                  size={28}
                />
              </span>
              <span>
                <strong lang="en">{badge.title}</strong>
                <small>{relativeDay(badge.awardedAt, now)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </TalkyCard>
  );
}
