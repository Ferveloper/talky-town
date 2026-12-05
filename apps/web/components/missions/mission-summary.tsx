import Link from "next/link";
import { CheckCircle2, Circle, Lightbulb } from "lucide-react";
import type { SessionSummaryResponse } from "@talkytown/shared";
import { AvatarDisplay, BadgeIcon, TalkyCard } from "@/components/ui/talky";

function headline(summary: SessionSummaryResponse, alias: string) {
  if (summary.session.status === "active") return "Tu práctica sigue abierta";
  if (summary.mission && !summary.mission.completed) return `¡Gran intento, ${alias}!`;
  return `¡Buen trabajo, ${alias}!`;
}

export function MissionSummary({
  summary,
  alias,
  avatarCode,
  profileId,
  totalXp,
  level,
}: {
  summary: SessionSummaryResponse;
  alias: string;
  avatarCode: string | null;
  profileId: string;
  totalXp?: number;
  level?: number;
}) {
  const { session, mission } = summary;
  const active = session.status === "active";
  return (
    <div className="narrow summary mission-summary">
      <h1>{headline(summary, alias)}</h1>
      <div className="summary-hero">
        <AvatarDisplay
          code={avatarCode}
          compact
          state={session.status === "completed" ? "celebrating" : "encouraging"}
        />
      </div>
      <TalkyCard className="summary-xp">
        <h2>{mission ? <span lang="en">{mission.title}</span> : "Conversación libre"}</h2>
        <p className="big-xp">{session.xpEarned} XP</p>
        <dl className="xp-breakdown">
          <div>
            <dt>Práctica</dt>
            <dd>+{summary.practiceXp} XP</dd>
          </div>
          {summary.completionRewardXp > 0 && (
            <div>
              <dt>{mission ? "Extra de misión" : "Extra por terminar"}</dt>
              <dd>+{summary.completionRewardXp} XP</dd>
            </div>
          )}
        </dl>
        {totalXp !== undefined && (
          <p className="total-xp">
            Progreso total: {totalXp} XP{level !== undefined ? ` · Nivel ${level}` : ""}
          </p>
        )}
      </TalkyCard>
      {mission && (
        <TalkyCard className="summary-objectives">
          <h2>Objetivos</h2>
          <ul className="objective-list">
            {mission.objectives.map((objective) => (
              <li key={objective.key} className={objective.met ? "done" : undefined}>
                {objective.met ? (
                  <CheckCircle2 size={22} aria-hidden />
                ) : (
                  <Circle size={22} aria-hidden />
                )}
                <span>
                  {objective.label}
                  <span className="sr-only">{objective.met ? " (cumplido)" : " (pendiente)"}</span>
                  <small lang="en">{objective.hint}</small>
                </span>
              </li>
            ))}
          </ul>
          <p>
            {mission.completed
              ? "¡Misión completada!"
              : `Misión sin completar · ${session.missionProgress}%`}
          </p>
        </TalkyCard>
      )}
      {summary.badgesEarned.length > 0 && (
        <section aria-label="Insignias nuevas" className="summary-badges">
          {summary.badgesEarned.map((badge) => (
            <TalkyCard key={badge.code} className="new-badge-card">
              <span className="new-badge-icon">
                <BadgeIcon icon={badge.icon} size={36} />
              </span>
              <div>
                <h2 lang="en">{badge.title}</h2>
                <p lang="en">{badge.description}</p>
                <strong>¡Nueva insignia desbloqueada!</strong>
              </div>
            </TalkyCard>
          ))}
        </section>
      )}
      {summary.practicedWords.length > 0 ? (
        <TalkyCard>
          <h2>Palabras practicadas</h2>
          <div className="word-list">
            {summary.practicedWords.map((word) => (
              <span lang="en" key={word}>
                {word}
              </span>
            ))}
          </div>
        </TalkyCard>
      ) : (
        <p>Consulta tu colección para ver el vocabulario guardado del perfil.</p>
      )}
      {mission && (
        <p className="mission-tip">
          <Lightbulb size={22} aria-hidden />
          <span>
            <strong>Recuerda:</strong> {mission.tip}
          </span>
        </p>
      )}
      <div className="summary-actions">
        {active ? (
          <Link
            href={`/child/${profileId}/sessions/${session.id}`}
            className="talky-button primary-action"
          >
            Continuar conversación
          </Link>
        ) : (
          <Link href={`/child/${profileId}/missions`} className="talky-button primary-action">
            Otra misión
          </Link>
        )}
        <Link href={`/child/${profileId}`} className="talky-button secondary">
          Volver al inicio
        </Link>
        <Link href={`/child/${profileId}/rewards`} className="talky-button secondary">
          Ver mi progreso
        </Link>
      </div>
    </div>
  );
}
