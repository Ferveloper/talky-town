"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type {
  ChildProfilesResponse,
  ChildProfileResponse,
  LearningReportResponse,
  ProgressResponse,
} from "@talkytown/shared";
import { api, errorText } from "@/lib/api";
import { learningLevelLabels, plural } from "@/lib/adult-progress";
import { VoicePreferences } from "./voice-preferences";
import { FallbackStateCard, LoadingCard, TalkyCard, RewardBadgeCard } from "@/components/ui/talky";
import { ProgressStatCards } from "./progress-stat-cards";
import { WeeklySummary } from "./weekly-summary";
import { MissionsProgress } from "./missions-progress";
import { PracticedWords } from "./practiced-words";
import { FrequentErrors } from "./frequent-errors";
import { LatestBadges } from "./latest-badges";
import { RecentActivity } from "./recent-activity";
export function AdultDashboard() {
  const [items, setItems] =
    useState<{ profile: ChildProfileResponse; progress: ProgressResponse }[]>();
  const [error, setError] = useState("");
  function load() {
    setItems(undefined);
    setError("");
    void api<ChildProfilesResponse>("/child-profiles")
      .then((profiles) =>
        Promise.all(
          profiles.items.map(async (profile) => ({
            profile,
            progress: await api<ProgressResponse>(`/child-profiles/${profile.id}/progress`),
          })),
        ),
      )
      .then(setItems)
      .catch((e) => setError(errorText(e)));
  }
  useEffect(load, []);
  return (
    <>
      <div className="row between">
        <div>
          <p className="eyebrow">Zona de adultos</p>
          <h1>Un vistazo a sus aventuras</h1>
        </div>
        <div className="action-row compact">
          <Link href="/adult/ai-settings" className="talky-button secondary">
            Configurar IA
          </Link>
          <Link href="/safety" className="talky-button secondary">
            Seguridad y privacidad
          </Link>
        </div>
      </div>
      <p>Perfiles y progreso compartidos de una demostración con datos ficticios.</p>
      <VoicePreferences />
      {error ? (
        <FallbackStateCard text={error} retry={load} />
      ) : !items ? (
        <LoadingCard />
      ) : !items.length ? (
        <TalkyCard>
          <p>Aún no hay perfiles. Prepara un explorador para empezar.</p>
          <Link className="talky-button" href="/profiles/new">
            Crear perfil
          </Link>
        </TalkyCard>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat">
              <strong>{items.length}</strong>Perfiles
            </div>
            <div className="stat">
              <strong>{items.reduce((sum, i) => sum + i.progress.xpTotal, 0)}</strong>XP total
            </div>
            <div className="stat">
              <strong>{items.reduce((sum, i) => sum + i.progress.completedSessions, 0)}</strong>
              Conversaciones completadas
            </div>
          </div>
          <TalkyCard>
            <h2>Progreso por perfil</h2>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Alias</th>
                    <th>Inglés</th>
                    <th>Nivel de juego</th>
                    <th>XP</th>
                    <th>Racha</th>
                    <th>Misiones distintas</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(({ profile, progress }) => (
                    <tr key={profile.id}>
                      <td>
                        <Link href={`/adult/profiles/${profile.id}`}>{profile.alias}</Link>
                      </td>
                      <td>{learningLevelLabels[profile.learningLevel]}</td>
                      <td>{progress.gamificationLevel}</td>
                      <td>{progress.xpTotal}</td>
                      <td>{plural(progress.streakDays, "día", "días")}</td>
                      <td>{progress.completedMissionCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TalkyCard>
        </>
      )}
      <p className="demo-notice">
        La demo no incluye cuentas privadas de visitantes, avisos automáticos a padres ni análisis
        de todo el historial.
      </p>
    </>
  );
}
export function AdultProfileScreen({ profileId }: { profileId: string }) {
  const [data, setData] = useState<{ profile: ChildProfileResponse; progress: ProgressResponse }>();
  const [error, setError] = useState("");
  const [weekStart, setWeekStart] = useState<string>();
  const [report, setReport] = useState<LearningReportResponse>();
  const [reportError, setReportError] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const reportRequest = useRef(0);
  function load() {
    setData(undefined);
    setError("");
    void Promise.all([
      api<ChildProfileResponse>(`/child-profiles/${profileId}`),
      api<ProgressResponse>(`/child-profiles/${profileId}/progress`),
    ])
      .then(([profile, progress]) => setData({ profile, progress }))
      .catch((e) => setError(errorText(e)));
  }
  function loadReport() {
    const request = ++reportRequest.current;
    setReportBusy(true);
    setReportError("");
    void api<LearningReportResponse>(
      `/child-profiles/${profileId}/learning-report${weekStart ? `?weekStart=${weekStart}` : ""}`,
    )
      .then((value) => request === reportRequest.current && setReport(value))
      .catch((e) => request === reportRequest.current && setReportError(errorText(e)))
      .finally(() => request === reportRequest.current && setReportBusy(false));
  }
  useEffect(load, [profileId]);
  useEffect(loadReport, [profileId, weekStart]);
  return (
    <>
      <Link className="back-link" href="/adult">
        ← Zona de adultos
      </Link>
      {error ? (
        <FallbackStateCard text={error} retry={load} />
      ) : !data ? (
        <LoadingCard />
      ) : (
        <div className="adult-profile">
          <div className="page-title left">
            <p className="eyebrow">Panel adulto</p>
            <h1>Progreso de {data.profile.alias}</h1>
            <p>
              Español → Inglés · Última práctica:{" "}
              {data.progress.lastPracticedAt
                ? new Date(data.progress.lastPracticedAt).toLocaleString("es-ES", {
                    timeZone: "Europe/Madrid",
                  })
                : "Todavía no ha practicado"}
            </p>
          </div>
          <ProgressStatCards progress={data.progress} />
          {reportError ? (
            <FallbackStateCard text={reportError} retry={loadReport} busy={reportBusy} />
          ) : !report ? (
            <LoadingCard />
          ) : (
            <WeeklySummary week={report.week} busy={reportBusy} onNavigate={setWeekStart} />
          )}
          <div className="adult-grid">
            <MissionsProgress
              completedMissionCodes={data.progress.completedMissionCodes}
              age={data.profile.age}
            />
            <PracticedWords vocabulary={data.progress.vocabulary} />
          </div>
          {report && <FrequentErrors errors={report.frequentErrors} />}
          {report && (
            <LatestBadges badges={report.latestBadges} catalog={data.progress.badgeCatalog} />
          )}
          <div className="adult-grid">
            <RecentActivity
              profileId={profileId}
              items={data.progress.recentSessions.slice(0, 5)}
            />
            <div className="adult-actions">
              <Link className="talky-button" href="/adult/ai-settings">
                Configurar IA
              </Link>
              <Link className="talky-button secondary" href="/safety">
                Seguridad y privacidad
              </Link>
            </div>
          </div>
          <h2 className="section-title">Todas las insignias</h2>
          <div className="card-grid">
            {data.progress.badgeCatalog.map((badge) => (
              <RewardBadgeCard key={badge.code} badge={badge} />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
