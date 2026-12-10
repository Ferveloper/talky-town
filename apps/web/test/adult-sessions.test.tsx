// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionListItem } from "@talkytown/shared";
import { ApiError, api } from "../lib/api";
import { AdultSessionsScreen } from "../components/parent/adult-sessions";
import { AdultSessionScreen } from "../components/parent/adult-session";
import { AdultSessionSummary } from "../components/parent/adult-session-summary";
import { ConversationPreview } from "../components/parent/conversation-preview";
import { profile, summary, turn } from "./adult-fixtures";

vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  api: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("AdultSessionsScreen", () => {
  const item = (id: string): SessionListItem => ({
    id,
    mode: "free-talk",
    missionCode: null,
    status: "completed",
    missionProgress: 0,
    xpEarned: 10,
    startedAt: "2026-12-09T10:00:00Z",
    endedAt: "2026-12-09T10:10:00Z",
  });
  it("lists sessions and appends the next page with «Cargar más»", async () => {
    vi.mocked(api).mockImplementation((async (path: string) => {
      if (path === "/child-profiles/profile") return profile;
      if (path.includes("cursor=s2"))
        return { items: [item("s3")], nextCursor: null } satisfies {
          items: SessionListItem[];
          nextCursor: string | null;
        };
      return { items: [item("s1"), item("s2")], nextCursor: "s2" };
    }) as typeof api);
    render(<AdultSessionsScreen profileId="profile" />);
    expect(await screen.findByRole("heading", { name: "Sesiones de Sofía" })).toBeVisible();
    const list = screen.getByRole("list", { name: "Sesiones" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getAllByRole("link")[0]).toHaveAttribute(
      "href",
      "/adult/profiles/profile/sessions/s1",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cargar más" }));
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(3));
    expect(screen.queryByRole("button", { name: "Cargar más" })).toBeNull();
    expect(vi.mocked(api)).toHaveBeenCalledWith(
      "/child-profiles/profile/sessions?limit=20&cursor=s2",
    );
  });
  it("shows an empty state", async () => {
    vi.mocked(api).mockImplementation((async (path: string) =>
      path === "/child-profiles/profile"
        ? profile
        : { items: [], nextCursor: null }) as typeof api);
    render(<AdultSessionsScreen profileId="profile" />);
    expect(await screen.findByText(/Todavía no hay sesiones/)).toBeVisible();
  });
});

describe("AdultSessionSummary", () => {
  it("handles a free conversation without a mission", () => {
    render(
      <AdultSessionSummary
        summary={{ ...summary, mission: null, session: { ...summary.session, missionCode: null } }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Conversación libre", level: 2 })).toBeVisible();
    expect(screen.queryByText("Objetivos de la misión")).toBeNull();
  });
  it("treats an open session calmly", () => {
    render(
      <AdultSessionSummary
        summary={{
          ...summary,
          mission: null,
          practicedWords: [],
          badgesEarned: [],
          completionRewardXp: 0,
          session: { ...summary.session, missionCode: null, status: "active", endedAt: null },
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/sigue abierta/);
    expect(screen.getByText(/No se registraron palabras/)).toBeVisible();
  });
  it("lists mission objectives with accessible state", () => {
    render(<AdultSessionSummary summary={summary} />);
    expect(screen.getByText("Misión sin completar · 67%")).toBeVisible();
    expect(screen.getAllByText("(cumplido)", { exact: false })).toHaveLength(2);
    expect(screen.getAllByText("(pendiente)", { exact: false })).toHaveLength(1);
  });
});

describe("ConversationPreview", () => {
  it("requests no turns until the adult opens it, then pages with «Cargar más»", async () => {
    vi.mocked(api).mockImplementation((async (path: string) =>
      path.includes("cursor=t2")
        ? { items: [turn("t3", "Great!", "avatar")], nextCursor: null }
        : {
            items: [turn("t1", "Hello!"), turn("t2", "I likes cats", "child")],
            nextCursor: "t2",
          }) as typeof api);
    render(<ConversationPreview sessionId="s1" alias="Sofía" />);
    const toggle = screen.getByRole("button", { name: "Ver conversación" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(vi.mocked(api)).not.toHaveBeenCalled();
    expect(screen.queryByText("I likes cats")).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText("I likes cats")).toBeVisible();
    // The child's turns carry the profile alias, never a gendered label.
    expect(screen.getByText("Sofía", { selector: ".bubble-author" })).toBeVisible();
    expect(screen.queryByText("Niño")).toBeNull();
    expect(screen.getByText(/conversación del niño/)).toBeVisible();
    expect(vi.mocked(api)).toHaveBeenCalledWith("/conversations/sessions/s1/turns?limit=50");
    fireEvent.click(screen.getByRole("button", { name: "Cargar más" }));
    expect(await screen.findByText("Great!")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Cargar más" })).toBeNull();
    // Closing and reopening reuses what was loaded.
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(vi.mocked(api)).toHaveBeenCalledTimes(2);
  });
  it("shows a calm message without text on 409 SAFETY_REVIEW_REQUIRED", async () => {
    vi.mocked(api).mockRejectedValue(new ApiError(409, { code: "SAFETY_REVIEW_REQUIRED" }));
    render(<ConversationPreview sessionId="s1" alias="Sofía" />);
    fireEvent.click(screen.getByRole("button", { name: "Ver conversación" }));
    expect(await screen.findByText(/necesita revisión de un administrador/)).toBeVisible();
    expect(screen.queryByRole("list", { name: "Mensajes de la conversación" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("shows a retry for other errors", async () => {
    vi.mocked(api).mockRejectedValue(new ApiError(503, { code: "BACKEND_UNAVAILABLE" }));
    render(<ConversationPreview sessionId="s1" alias="Sofía" />);
    fireEvent.click(screen.getByRole("button", { name: "Ver conversación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/No podemos conectar/);
  });
});

describe("AdultSessionScreen", () => {
  it("loads the summary, hides the conversation and rejects another profile's session", async () => {
    vi.mocked(api).mockImplementation((async (path: string) =>
      path.endsWith("/summary") ? summary : profile) as typeof api);
    const { unmount } = render(<AdultSessionScreen profileId="profile" sessionId="session" />);
    expect(await screen.findByRole("heading", { name: "Sesión de Sofía" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Ver conversación" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(vi.mocked(api).mock.calls.some(([path]) => String(path).includes("/turns"))).toBe(false);
    unmount();
    render(<AdultSessionScreen profileId="another" sessionId="session" />);
    expect(await screen.findByRole("alert")).toBeVisible();
  });
});
