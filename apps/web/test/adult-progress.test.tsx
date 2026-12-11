// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProgressResponse } from "@talkytown/shared";
import { ApiError, api } from "../lib/api";
import { plural, relativeDay, sessionWhen, weekRangeLabel } from "../lib/adult-progress";
import { AdultDashboard, AdultProfileScreen } from "../components/parent/adult-screens";
import { FrequentErrors } from "../components/parent/frequent-errors";
import { LatestBadges } from "../components/parent/latest-badges";
import { MissionsProgress } from "../components/parent/missions-progress";
import { PracticedWords } from "../components/parent/practiced-words";
import { ProgressStatCards } from "../components/parent/progress-stat-cards";
import { RecentActivity } from "../components/parent/recent-activity";
import { WeeklySummary } from "../components/parent/weekly-summary";
import { progress, profile, report, session, vocabulary } from "./adult-fixtures";

vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  api: vi.fn(),
}));

vi.mock("../components/layout/app-shell", () => ({
  useAdult: () => ({ adult: { id: "adult" } }),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("relative dates in Europe/Madrid", () => {
  const now = new Date("2026-12-10T10:00:00Z");
  it("names today, yesterday and older days by Madrid calendar days", () => {
    expect(relativeDay("2026-12-10T09:00:00Z", now)).toBe("Hoy");
    expect(relativeDay("2026-12-09T20:00:00Z", now)).toBe("Ayer");
    expect(relativeDay("2026-12-08T10:00:00Z", now)).toBe("Hace 2 días");
  });
  it("counts the day boundary in Madrid, not UTC", () => {
    // 23:30 UTC on the 9th is already 00:30 on the 10th in Madrid (winter, UTC+1).
    expect(relativeDay("2026-12-09T23:30:00Z", now)).toBe("Hoy");
    expect(relativeDay("2026-12-09T22:30:00Z", now)).toBe("Ayer");
    expect(relativeDay("2026-12-10T22:30:00Z", new Date("2026-12-10T23:30:00Z"))).toBe("Ayer");
  });
  it("shows the relative day only while it is not already a date", () => {
    expect(sessionWhen("2026-12-09T17:00:00Z", now)).toBe("Ayer · 9 dic 2026, 18:00");
    expect(sessionWhen("2026-12-08T17:00:00Z", now)).toBe("Hace 2 días · 8 dic 2026, 18:00");
    expect(sessionWhen("2026-05-18T16:00:00Z", now)).toBe("18 may 2026, 18:00");
  });
  it("pluralises day counts", () => {
    expect(plural(1, "día", "días")).toBe("1 día");
    expect(plural(0, "día", "días")).toBe("0 días");
  });
  it("formats the Monday to Sunday range", () => {
    expect(weekRangeLabel("2026-12-07")).toMatch(/7 dic.*13 dic.*2026/);
  });
});

describe("ProgressStatCards", () => {
  it("shows sessions, XP, English level beside the game level, and the streak", () => {
    render(<ProgressStatCards progress={progress} />);
    expect(screen.getByText("5")).toBeVisible();
    expect(screen.getByText("Sesiones completadas")).toBeVisible();
    expect(screen.getByText("120")).toBeVisible();
    expect(screen.getByText("Explorador")).toBeVisible();
    expect(screen.getByText("Nivel de inglés")).toBeVisible();
    expect(screen.getByText("Nivel de juego 3")).toBeVisible();
    expect(screen.getByText("3 días", { selector: "strong" })).toBeVisible();
  });
});

describe("WeeklySummary", () => {
  it("gives every weekday a text state and shows week totals without any goal", () => {
    render(<WeeklySummary week={report.week} onNavigate={vi.fn()} />);
    const days = within(screen.getByRole("list", { name: "Días de práctica de la semana" }));
    expect(days.getAllByRole("listitem")).toHaveLength(7);
    expect(days.getByText("Lunes: practicó")).toBeInTheDocument();
    expect(days.getByText("Martes: sin práctica")).toBeInTheDocument();
    expect(days.getByText("Domingo: sin práctica")).toBeInTheDocument();
    expect(screen.getByText("Practicó 3 días de 7.")).toBeVisible();
    const stats = within(screen.getByText("Sesiones").closest("dl")!);
    expect(stats.getByText("Sesiones").nextSibling).toHaveTextContent("4");
    expect(stats.getByText("XP").nextSibling).toHaveTextContent("95");
    expect(stats.getByText("Misiones").nextSibling).toHaveTextContent("2");
    expect(stats.getByText("Palabras nuevas").nextSibling).toHaveTextContent("22");
    expect(screen.getByText("+2 más")).toBeVisible();
    expect(screen.queryByText(/objetivo semanal/i)).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
  it("navigates to the previous week and disables next on the current week", () => {
    const onNavigate = vi.fn();
    render(<WeeklySummary week={report.week} onNavigate={onNavigate} />);
    expect(screen.getByRole("button", { name: /Semana siguiente/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Semana anterior/ }));
    expect(onNavigate).toHaveBeenCalledWith("2026-11-30");
  });
  it("enables next week and says so calmly when nothing was practised", () => {
    const onNavigate = vi.fn();
    render(
      <WeeklySummary
        week={{
          ...report.week,
          nextWeekStart: "2026-12-07",
          practiceDays: [false, false, false, false, false, false, false],
          newWords: [],
          newWordCount: 0,
        }}
        onNavigate={onNavigate}
      />,
    );
    expect(screen.getByText(/No hubo práctica esta semana/)).toBeVisible();
    expect(screen.queryByText("Palabras nuevas de la semana")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Semana siguiente/ }));
    expect(onNavigate).toHaveBeenCalledWith("2026-12-07");
  });
});

describe("MissionsProgress", () => {
  it("counts distinct completed codes over the missions for the age", () => {
    render(
      <MissionsProgress
        age={8}
        completedMissionCodes={["animal-adventure", "animal-adventure", "ice-cream-shop"]}
      />,
    );
    // Age 8 can play three missions; two distinct codes are completed.
    expect(screen.getByText("2", { selector: "strong" })).toBeVisible();
    expect(screen.getByText(/de 3/)).toBeVisible();
  });
  it("ignores completed codes outside the age window, so N never exceeds M", () => {
    // A 5-year-old can play two missions; ice-cream-shop (8-12) and unknown codes do not count.
    render(
      <MissionsProgress
        age={5}
        completedMissionCodes={[
          "meet-a-new-friend",
          "animal-adventure",
          "ice-cream-shop",
          "space-explorer",
          "retired-mission",
        ]}
      />,
    );
    expect(screen.getByText("2", { selector: "strong" })).toBeVisible();
    expect(screen.getByText(/de 2/)).toBeVisible();
  });
  it("uses the age window: a 5-year-old has two missions", () => {
    render(<MissionsProgress age={5} completedMissionCodes={[]} />);
    expect(screen.getByText("0", { selector: "strong" })).toBeVisible();
    expect(screen.getByText(/de 2/)).toBeVisible();
  });
});

describe("PracticedWords", () => {
  it("shows a friendly empty state", () => {
    render(<PracticedWords vocabulary={[]} />);
    expect(screen.getByText(/Aún no hay palabras practicadas/)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("shows no button when everything fits", () => {
    render(<PracticedWords vocabulary={vocabulary(12)} />);
    expect(screen.getAllByText(/^word/)).toHaveLength(12);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("shows twelve chips and expands the vocabulary table with «+N más»", () => {
    render(<PracticedWords vocabulary={vocabulary(15)} />);
    expect(screen.getAllByText(/^word/)).toHaveLength(12);
    expect(screen.queryByRole("table")).toBeNull();
    const more = screen.getByRole("button", { name: "+3 más" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    const table = screen.getByRole("table", { name: "Vocabulario del perfil" });
    expect(within(table).getAllByRole("row")).toHaveLength(16);
    expect(screen.getByRole("button", { name: "Ver menos" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});

describe("FrequentErrors", () => {
  it("shows an encouraging empty state", () => {
    render(<FrequentErrors errors={[]} />);
    expect(screen.getByRole("heading", { name: "Área de mejora" })).toBeVisible();
    expect(screen.getByText(/Todavía no hay errores que se repitan/)).toBeVisible();
    expect(screen.queryByRole("list")).toBeNull();
  });
  it("shows from → to with the count and explanation, never sentences", () => {
    render(<FrequentErrors errors={report.frequentErrors} />);
    const first = screen.getAllByRole("listitem")[0]!;
    expect(first).toHaveTextContent("likes → like");
    expect(within(first).getByText("likes")).toHaveAttribute("lang", "en");
    expect(first).toHaveTextContent("×3 veces");
    expect(within(first).getByText('Use "like" with "I".')).toBeVisible();
    expect(screen.getAllByRole("listitem")[1]).toHaveTextContent("×1 vez");
    expect(screen.getByText(/no frases completas/)).toBeVisible();
  });
});

describe("LatestBadges", () => {
  it("lists at most three badges with their relative date", () => {
    render(
      <LatestBadges
        badges={[...report.latestBadges, report.latestBadges[0]!].map((b, i) => ({
          ...b,
          code: `${b.code}-${i}`,
        }))}
        catalog={progress.badgeCatalog}
        now={new Date("2026-12-10T10:00:00Z")}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getAllByText("Hoy")).toHaveLength(2);
    expect(screen.getByText("Ayer")).toBeVisible();
  });
  it("shows an empty state", () => {
    render(<LatestBadges badges={[]} catalog={[]} />);
    expect(screen.getByText(/Aún no hay insignias/)).toBeVisible();
  });
});

describe("RecentActivity", () => {
  const now = new Date("2026-12-10T10:00:00Z");
  it("links each entry to the adult session view and names missions and free talk", () => {
    render(
      <RecentActivity
        profileId="profile"
        now={now}
        items={[
          {
            ...session,
            id: "s1",
            missionCode: "animal-adventure",
            startedAt: "2026-12-10T08:00:00Z",
          },
          { ...session, id: "s2", missionCode: null, startedAt: "2026-12-09T08:00:00Z" },
          {
            ...session,
            id: "s3",
            missionCode: "ice-cream-shop",
            startedAt: "2026-12-08T08:00:00Z",
          },
        ]}
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/adult/profiles/profile/sessions/s1");
    expect(links[0]).toHaveTextContent("Animal Adventure");
    expect(links[0]).toHaveTextContent("Hoy");
    expect(links[1]).toHaveTextContent("Conversación libre");
    expect(links[1]).toHaveTextContent("Ayer");
    expect(links[2]).toHaveTextContent("Hace 2 días");
    expect(links.every((link) => !link.getAttribute("href")?.startsWith("/child/"))).toBe(true);
    expect(screen.getByRole("link", { name: "Ver todas las sesiones" })).toHaveAttribute(
      "href",
      "/adult/profiles/profile/sessions",
    );
  });
  it("shows an empty state but keeps the link to all sessions", () => {
    render(<RecentActivity profileId="profile" items={[]} />);
    expect(screen.getByText(/Aún no hay actividad/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Ver todas las sesiones" })).toBeVisible();
  });
});

describe("AdultProfileScreen", () => {
  function mockApi(handlers: Record<string, () => unknown>) {
    vi.mocked(api).mockImplementation(async (path: string) => {
      for (const [key, handler] of Object.entries(handlers))
        if (path.startsWith(key)) return handler() as never;
      throw new Error(`unexpected ${path}`);
    });
  }
  it("composes the dashboard and navigates to the previous week", async () => {
    mockApi({
      "/child-profiles/profile/learning-report": () => report,
      "/child-profiles/profile/progress": () => progress,
      "/child-profiles/profile": () => profile,
    });
    render(<AdultProfileScreen profileId="profile" />);
    expect(await screen.findByRole("heading", { name: "Progreso de Sofía" })).toBeVisible();
    await screen.findByText("Resumen semanal");
    expect(screen.getByRole("link", { name: "Seguridad y privacidad" })).toHaveAttribute(
      "href",
      "/safety",
    );
    expect(screen.getByRole("link", { name: "Configurar IA" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Ver todas las sesiones" })).toBeVisible();
    expect(vi.mocked(api)).toHaveBeenCalledWith("/child-profiles/profile/learning-report");
    fireEvent.click(screen.getByRole("button", { name: /Semana anterior/ }));
    await waitFor(() =>
      expect(vi.mocked(api)).toHaveBeenCalledWith(
        "/child-profiles/profile/learning-report?weekStart=2026-11-30",
      ),
    );
  });
  it("keeps the rest of the page when only the weekly report fails", async () => {
    mockApi({
      "/child-profiles/profile/learning-report": () => {
        throw new ApiError(503, { code: "BACKEND_UNAVAILABLE" });
      },
      "/child-profiles/profile/progress": () => progress,
      "/child-profiles/profile": () => profile,
    });
    render(<AdultProfileScreen profileId="profile" />);
    expect(await screen.findByRole("heading", { name: "Progreso de Sofía" })).toBeVisible();
    expect(await screen.findByRole("alert")).toHaveTextContent(/No podemos conectar/);
    expect(screen.getByText("Sesiones completadas")).toBeVisible();
  });
});

describe("AdultDashboard", () => {
  it("requests the progress of every profile in parallel and links to safety", async () => {
    const resolvers: (() => void)[] = [];
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/child-profiles")
        return { items: [profile, { ...profile, id: "other", alias: "Leo" }] };
      if (path.endsWith("/progress"))
        return new Promise<ProgressResponse>((resolve) => resolvers.push(() => resolve(progress)));
      return { providers: [] };
    }) as typeof api);
    render(<AdultDashboard />);
    // Both progress requests are in flight before either one resolves.
    await waitFor(() => expect(resolvers).toHaveLength(2));
    resolvers.forEach((resolve) => resolve());
    expect(await screen.findByRole("heading", { name: "Progreso por perfil" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Seguridad y privacidad" })).toHaveAttribute(
      "href",
      "/safety",
    );
    expect(screen.getByRole("link", { name: "Leo" })).toBeVisible();
  });

  it("writes the streak in the singular for one day", async () => {
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/child-profiles") return { items: [profile] };
      if (path.endsWith("/progress")) return { ...progress, streakDays: 1 };
      return { providers: [] };
    }) as typeof api);
    render(<AdultDashboard />);
    expect(await screen.findByRole("cell", { name: "1 día" })).toBeVisible();
    expect(screen.queryByText("1 días")).not.toBeInTheDocument();
  });
});
