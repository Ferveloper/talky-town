"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ChildProfileResponse, SessionSummaryResponse } from "@talkytown/shared";
import { ApiError, api, errorText } from "@/lib/api";
import { FallbackStateCard, LoadingCard } from "@/components/ui/talky";
import { AdultSessionSummary } from "./adult-session-summary";
import { ConversationPreview } from "./conversation-preview";

export function AdultSessionScreen({
  profileId,
  sessionId,
}: {
  profileId: string;
  sessionId: string;
}) {
  const [data, setData] = useState<{
    summary: SessionSummaryResponse;
    profile: ChildProfileResponse;
  }>();
  const [error, setError] = useState("");
  function load() {
    setData(undefined);
    setError("");
    void Promise.all([
      api<SessionSummaryResponse>(`/conversations/sessions/${sessionId}/summary`),
      api<ChildProfileResponse>(`/child-profiles/${profileId}`),
    ])
      .then(([summary, profile]) => {
        if (summary.session.childProfileId !== profileId)
          throw new ApiError(404, { code: "RESOURCE_NOT_FOUND" });
        setData({ summary, profile });
      })
      .catch((e) => setError(errorText(e)));
  }
  useEffect(load, [profileId, sessionId]);
  return (
    <div className="adult-profile">
      <Link className="back-link" href={`/adult/profiles/${profileId}/sessions`}>
        ← Sesiones
      </Link>
      {error ? (
        <FallbackStateCard text={error} retry={load} />
      ) : !data ? (
        <LoadingCard />
      ) : (
        <>
          <div className="page-title left">
            <p className="eyebrow">Panel adulto</p>
            <h1>Sesión de {data.profile.alias}</h1>
          </div>
          <AdultSessionSummary summary={data.summary} />
          <ConversationPreview sessionId={sessionId} alias={data.profile.alias} />
        </>
      )}
    </div>
  );
}
