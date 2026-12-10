"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type {
  ChildProfileResponse,
  SessionListItem,
  SessionListResponse,
  SessionStatus,
} from "@talkytown/shared";
import { api, errorText } from "@/lib/api";
import { FallbackStateCard, LoadingCard, TalkyCard } from "@/components/ui/talky";
import { formatDateTime, relativeDay } from "@/lib/adult-progress";
import { SessionIcon, SessionTitle } from "./session-labels";

const statusLabels: Record<SessionStatus, string> = {
  active: "En curso",
  completed: "Completada",
  abandoned: "Sin terminar",
};

export function SessionStatusChip({ status }: { status: SessionStatus }) {
  return <span className={`status-chip ${status}`}>{statusLabels[status]}</span>;
}

export function AdultSessionsScreen({ profileId }: { profileId: string }) {
  const [profile, setProfile] = useState<ChildProfileResponse>();
  const [items, setItems] = useState<SessionListItem[]>();
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [moreError, setMoreError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const generation = useRef(0);
  function load() {
    const current = ++generation.current;
    setItems(undefined);
    setError("");
    setMoreError("");
    void Promise.all([
      api<ChildProfileResponse>(`/child-profiles/${profileId}`),
      api<SessionListResponse>(`/child-profiles/${profileId}/sessions?limit=20`),
    ])
      .then(([child, page]) => {
        if (current !== generation.current) return;
        setProfile(child);
        setItems(page.items);
        setNext(page.nextCursor);
      })
      .catch((e) => current === generation.current && setError(errorText(e)));
  }
  function loadMore() {
    if (!next) return;
    const current = generation.current;
    setLoadingMore(true);
    setMoreError("");
    void api<SessionListResponse>(
      `/child-profiles/${profileId}/sessions?limit=20&cursor=${encodeURIComponent(next)}`,
    )
      .then((page) => {
        if (current !== generation.current) return;
        setItems((old) => {
          const seen = new Set((old ?? []).map((item) => item.id));
          return [...(old ?? []), ...page.items.filter((item) => !seen.has(item.id))];
        });
        setNext(page.nextCursor);
      })
      .catch((e) => current === generation.current && setMoreError(errorText(e)))
      .finally(() => current === generation.current && setLoadingMore(false));
  }
  useEffect(load, [profileId]);
  return (
    <div className="adult-profile">
      <Link className="back-link" href={`/adult/profiles/${profileId}`}>
        ← Progreso{profile ? ` de ${profile.alias}` : ""}
      </Link>
      <div className="page-title left">
        <p className="eyebrow">Panel adulto</p>
        <h1>Sesiones{profile ? ` de ${profile.alias}` : ""}</h1>
        <p>De la más reciente a la más antigua. Abre una sesión para ver su resumen.</p>
      </div>
      {error ? (
        <FallbackStateCard text={error} retry={load} />
      ) : !items ? (
        <LoadingCard />
      ) : items.length === 0 ? (
        <TalkyCard>
          <p>Todavía no hay sesiones. Aparecerán aquí cuando empiece a practicar.</p>
        </TalkyCard>
      ) : (
        <TalkyCard className="adult-card">
          <ul className="activity-list session-list" aria-label="Sesiones">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={`/adult/profiles/${profileId}/sessions/${item.id}`}>
                  <SessionIcon missionCode={item.missionCode} />
                  <span className="activity-title">
                    <SessionTitle missionCode={item.missionCode} />
                    <small>
                      {relativeDay(item.startedAt)} · {formatDateTime(item.startedAt)}
                    </small>
                  </span>
                  <span className="activity-meta">
                    <SessionStatusChip status={item.status} />
                    <small>{item.xpEarned} XP</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {moreError && <FallbackStateCard text={moreError} retry={loadMore} busy={loadingMore} />}
          {next && (
            <button
              type="button"
              className="talky-button secondary"
              disabled={loadingMore}
              onClick={loadMore}
            >
              {loadingMore ? "Cargando…" : "Cargar más"}
            </button>
          )}
        </TalkyCard>
      )}
    </div>
  );
}
