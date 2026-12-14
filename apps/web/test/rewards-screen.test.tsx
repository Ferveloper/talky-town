// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProgressResponse } from "@talkytown/shared";
import { api, ApiError } from "../lib/api";
import { RewardsScreen } from "../components/gamification/rewards-screen";
import { progress, session } from "./adult-fixtures";

vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  api: vi.fn(),
}));

const withLockedBadge: ProgressResponse = {
  ...progress,
  badgeCatalog: [
    ...progress.badgeCatalog,
    {
      code: "mission-complete",
      title: "Mission Complete",
      description: "Complete a guided mission.",
      icon: "badge-check",
      unlocked: false,
      awardedAt: null,
    },
  ],
  recentSessions: [
    session,
    { ...session, id: "active", missionCode: null, status: "active", xpEarned: 5 },
  ],
};

beforeEach(() => vi.mocked(api).mockReset());
afterEach(cleanup);

describe("RewardsScreen", () => {
  it("shows XP, streak, badges, practised words and recent adventures", async () => {
    vi.mocked(api).mockResolvedValue(withLockedBadge);
    render(<RewardsScreen profileId="profile" />);
    expect(screen.getByRole("status")).toHaveTextContent("Preparando tu aventura…");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Mi colección de aventuras" }),
    ).toBeVisible();
    expect(api).toHaveBeenCalledWith("/child-profiles/profile/progress");
    expect(screen.getByRole("link", { name: "← Mi rincón" })).toHaveAttribute(
      "href",
      "/child/profile",
    );
    expect(screen.getByText("Nivel 3")).toBeVisible();
    expect(screen.getByText("120 XP")).toBeVisible();
    expect(screen.getByLabelText("Progreso al siguiente nivel")).toHaveAttribute("value", "20");
    expect(screen.getByText("30 XP para el siguiente nivel")).toBeVisible();
    expect(screen.getByText("3 días de racha")).toBeVisible();

    const unlocked = screen.getByRole("heading", { name: "First Chat" }).closest("section")!;
    expect(within(unlocked).getByText("¡Conseguida!")).toBeVisible();
    const locked = screen.getByRole("heading", { name: "Mission Complete" }).closest("section")!;
    expect(within(locked).getByText("Por descubrir")).toBeVisible();
    expect(locked).toHaveClass("locked");

    for (const word of ["word1", "word2", "word3"]) expect(screen.getByText(word)).toBeVisible();
    expect(
      screen.getByRole("link", { name: "animal-adventure · Ver conversación · 45 XP" }),
    ).toHaveAttribute("href", "/child/profile/sessions/session");
    expect(
      screen.getByRole("link", { name: "Conversación libre · Continuar · 5 XP" }),
    ).toHaveAttribute("href", "/child/profile/sessions/active");
  });

  it("invites the child to start when there are no words or sessions yet", async () => {
    vi.mocked(api).mockResolvedValue({
      ...progress,
      badgeCatalog: [],
      vocabulary: [],
      recentSessions: [],
      streakDays: 1,
    });
    render(<RewardsScreen profileId="profile" />);
    expect(await screen.findByText(/Tu primera palabra está por descubrir/)).toBeVisible();
    expect(screen.getByText("Aquí aparecerán tus conversaciones.")).toBeVisible();
    expect(screen.getByText("1 día de racha")).toBeVisible();
    expect(screen.queryByText("¡Conseguida!")).toBeNull();
  });

  it("shows a friendly retryable error instead of technical text", async () => {
    vi.mocked(api).mockRejectedValueOnce(new ApiError(503, { code: "DATABASE_UNAVAILABLE" }));
    render(<RewardsScreen profileId="profile" />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("El servidor de datos no está disponible");
    expect(alert).not.toHaveTextContent("DATABASE_UNAVAILABLE");
    expect(screen.queryByRole("heading", { name: "Mis insignias" })).toBeNull();
    vi.mocked(api).mockResolvedValueOnce(progress);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Mis insignias" })).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reloads when the profile changes", async () => {
    vi.mocked(api).mockResolvedValue(progress);
    const view = render(<RewardsScreen profileId="profile" />);
    await screen.findByRole("heading", { name: "Mis insignias" });
    await act(async () => view.rerender(<RewardsScreen profileId="other" />));
    expect(api).toHaveBeenLastCalledWith("/child-profiles/other/progress");
    expect(api).toHaveBeenCalledTimes(2);
  });
});
