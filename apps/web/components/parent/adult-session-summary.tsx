import { CheckCircle2, Circle } from "lucide-react";
import type { SessionSummaryResponse } from "@talkytown/shared";
import { BadgeIcon, TalkyCard } from "@/components/ui/talky";
import { formatDateTime } from "@/lib/adult-progress";
import { SessionStatusChip } from "./adult-sessions";
import { SessionTitle } from "./session-labels";

/** Educational summary of one session for the adult: metadata and learning, never turn text. */
export function AdultSessionSummary({ summary }: { summary: SessionSummaryResponse }) {
  const { session, mission } = summary;
  return (
    <>
      <TalkyCard className="adult-card">
        <h2>
          <SessionTitle missionCode={session.missionCode} />
        </h2>
        <p className="row wrap">
          <SessionStatusChip status={session.status} />
          <span className="muted">Empezó el {formatDateTime(session.startedAt)}</span>
        </p>
        {session.status === "active" && (
          <p className="calm-notice" role="status">
            Esta sesión sigue abierta. El resumen se irá completando mientras practica.
          </p>
        )}
        <dl className="week-stats">
          <div>
            <dt>XP de la sesión</dt>
            <dd>{session.xpEarned}</dd>
          </div>
          <div>
            <dt>Práctica</dt>
            <dd>+{summary.practiceXp} XP</dd>
          </div>
          {summary.completionRewardXp > 0 && (
            <div>
              <dt>Extra por terminar</dt>
              <dd>+{summary.completionRewardXp} XP</dd>
            </div>
          )}
        </dl>
      </TalkyCard>
      {mission ? (
        <TalkyCard className="adult-card">
          <h2>Objetivos de la misión</h2>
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
              ? "Misión completada."
              : `Misión sin completar · ${session.missionProgress}%`}
          </p>
        </TalkyCard>
      ) : (
        <TalkyCard className="adult-card">
          <h2>Práctica libre</h2>
          <p>Práctica sin objetivos: el niño habla de lo que le apetece con su acompañante.</p>
        </TalkyCard>
      )}
      <TalkyCard className="adult-card">
        <h2>Palabras practicadas</h2>
        {summary.practicedWords.length > 0 ? (
          <div className="word-list">
            {summary.practicedWords.map((word) => (
              <span lang="en" key={word}>
                {word}
              </span>
            ))}
          </div>
        ) : (
          <p>No se registraron palabras nuevas en esta sesión.</p>
        )}
      </TalkyCard>
      {summary.badgesEarned.length > 0 && (
        <TalkyCard className="adult-card">
          <h2>Insignias conseguidas</h2>
          <ul className="latest-badge-list">
            {summary.badgesEarned.map((badge) => (
              <li key={badge.code}>
                <span className="new-badge-icon">
                  <BadgeIcon icon={badge.icon} size={28} />
                </span>
                <span>
                  <strong lang="en">{badge.title}</strong>
                  <small lang="en">{badge.description}</small>
                </span>
              </li>
            ))}
          </ul>
        </TalkyCard>
      )}
    </>
  );
}
