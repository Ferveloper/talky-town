// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  missionCatalog,
  type ChildProfileResponse,
  type MessageResponse,
  type MissionResponse,
  type SessionResponse,
  type SessionSummaryResponse,
  type TurnResponse,
} from "@talkytown/shared";
import { api } from "../lib/api";
import {
  ConversationScreen,
  SessionSummaryScreen,
} from "../components/conversation/conversation-screen";
import { MissionCelebration } from "../components/missions/mission-celebration";
import { MissionHeader } from "../components/missions/mission-header";
import { MissionSelectorCard } from "../components/missions/mission-selector-card";
import { MissionSummary } from "../components/missions/mission-summary";
import { RecommendedMission, recommendedMission } from "../components/missions/recommended-mission";

vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  api: vi.fn(),
}));
vi.mock("../components/layout/app-shell", () => ({
  useAdult: () => ({ adult: { id: "adult" } }),
}));

const missions: MissionResponse[] = missionCatalog.map((m, index) => ({
  id: `mission-${index}`,
  code: m.code,
  title: m.title,
  description: m.description,
  minAge: m.minAge,
  maxAge: m.maxAge,
  estimatedXp: m.estimatedXp,
  icon: m.icon,
  difficulty: m.difficulty,
  objectives: m.objectives.map(({ key, label, hint }) => ({ key, label, hint })),
}));
const animal = missions[1]!;
const startedAt = "2026-10-11T10:00:00Z";
const session: SessionResponse = {
  id: "session",
  childProfileId: "profile",
  avatarCode: "luna",
  missionCode: "animal-adventure",
  mode: "guided-mission",
  status: "active",
  missionProgress: 0,
  xpEarned: 0,
  aiProviderType: "mock",
  aiModel: "talkytown-mock",
  startedAt,
  endedAt: null,
};
const profile: ChildProfileResponse = {
  id: "profile",
  alias: "Star",
  age: 8,
  ageBand: "8-10",
  nativeLanguage: "es",
  targetLanguage: "en",
  learningLevel: "starter",
  avatarCode: "luna",
  xpTotal: 45,
  gamificationLevel: 1,
  streakDays: 1,
};
const summary: SessionSummaryResponse = {
  session: { ...session, status: "completed", missionProgress: 100, xpEarned: 45 },
  practiceXp: 15,
  completionRewardXp: 30,
  practicedWords: ["dog", "cat"],
  badgesEarned: [
    {
      code: "mission-complete",
      title: "Mission Complete",
      description: "Complete a guided mission.",
      icon: "badge-check",
      awardedAt: startedAt,
    },
    {
      code: "animal-explorer",
      title: "Animal Explorer",
      description: "Practice animal words.",
      icon: "paw-print",
      awardedAt: startedAt,
    },
  ],
  mission: {
    code: "animal-adventure",
    title: "Animal Adventure",
    icon: "🐾",
    completed: true,
    tip: "Para decir lo que te gusta usa «I like».",
    objectives: animal.objectives.map((objective) => ({ ...objective, met: true })),
  },
};
function turn(id: string, content: string, role: TurnResponse["role"] = "avatar"): TurnResponse {
  return {
    id,
    content,
    role,
    inputMode: "text",
    correction: { needed: false },
    xpAwarded: 0,
    createdAt: startedAt,
  };
}

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("MissionSelectorCard", () => {
  it("shows icon, age, difficulty, XP chip and an accessible start button", () => {
    const onStart = vi.fn();
    render(<MissionSelectorCard mission={animal} busy={false} onStart={onStart} />);
    expect(screen.getByText("🐾")).toBeInTheDocument();
    expect(screen.getByText("5–10 años")).toBeVisible();
    expect(screen.getByRole("img", { name: "Dificultad: 1 de 3" })).toBeInTheDocument();
    expect(screen.getByText(/\+30 XP/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Empezar Animal Adventure" }));
    expect(onStart).toHaveBeenCalledOnce();
  });
  it("marks completed missions and disables the button while busy", () => {
    render(<MissionSelectorCard mission={missions[3]!} busy completed onStart={vi.fn()} />);
    expect(screen.getByRole("img", { name: "Dificultad: 3 de 3" })).toBeInTheDocument();
    expect(screen.getByText("Completada")).toBeVisible();
    expect(screen.getByRole("button", { name: "Empezar Space Explorer" })).toBeDisabled();
  });
});

describe("RecommendedMission", () => {
  it("picks the first mission not yet completed", () => {
    expect(recommendedMission(missions, [])?.code).toBe("meet-a-new-friend");
    expect(recommendedMission(missions, ["meet-a-new-friend"])?.code).toBe("animal-adventure");
    expect(
      recommendedMission(
        missions,
        missions.map((m) => m.code),
      ),
    ).toBeUndefined();
  });
  it("starts the recommended mission and links to the full list", () => {
    const onStart = vi.fn();
    render(
      <RecommendedMission
        missions={missions.slice(1)}
        completedCodes={["animal-adventure"]}
        busy={false}
        onStart={onStart}
        missionsHref="/child/p/missions"
      />,
    );
    expect(screen.queryByRole("button", { name: "Empezar Animal Adventure" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Empezar Ice Cream Shop" }));
    expect(onStart).toHaveBeenCalledWith("ice-cream-shop");
    expect(screen.getByRole("link", { name: /Ir a una misión/ })).toHaveAttribute(
      "href",
      "/child/p/missions",
    );
  });
  it("congratulates when every mission is done", () => {
    render(
      <RecommendedMission
        missions={[animal]}
        completedCodes={["animal-adventure"]}
        busy={false}
        onStart={vi.fn()}
        missionsHref="/m"
      />,
    );
    expect(screen.getByText(/completado todas tus misiones/)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("MissionHeader", () => {
  it.each([
    [0, 0, "Nombra un animal", "A lion!"],
    [33, 1, "Di qué animal te gusta", "I like cats."],
    [67, 2, "Nombra otro animal", "An elephant!"],
  ])("at %i%% shows the current objective and %i met", (progress, met, label, hint) => {
    render(
      <MissionHeader
        title="Animal Adventure"
        icon="🐾"
        objectives={animal.objectives}
        progress={progress}
      />,
    );
    expect(screen.getByRole("heading", { name: "Animal Adventure" })).toBeVisible();
    expect(screen.getByTestId("mission-current")).toHaveTextContent(label);
    expect(screen.getByTestId("mission-current")).toHaveTextContent(hint);
    expect(screen.getByRole("progressbar", { name: "Progreso de la misión" })).toHaveAttribute(
      "value",
      String(progress),
    );
    const items = within(screen.getByRole("list", { name: "Objetivos de la misión" })).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(3);
    expect(items.filter((item) => item.className === "done")).toHaveLength(met);
    expect(screen.getByText(`${progress}%`)).toBeVisible();
  });
  it("shows every objective done at 100%", () => {
    render(
      <MissionHeader
        title="Animal Adventure"
        icon="🐾"
        objectives={animal.objectives}
        progress={100}
      />,
    );
    expect(screen.queryByTestId("mission-current")).toBeNull();
    expect(screen.getAllByText("(cumplido)", { exact: false })).toHaveLength(3);
  });
});

describe("MissionCelebration", () => {
  it("announces completion and the extra XP", () => {
    render(<MissionCelebration xp={30} />);
    expect(screen.getByRole("status")).toHaveTextContent("¡Misión completada! +30 XP");
  });
});

describe("MissionSummary", () => {
  it("shows XP split, objectives, one card per badge, words, tip and actions", () => {
    render(
      <MissionSummary
        summary={summary}
        alias="Star"
        avatarCode="luna"
        profileId="profile"
        totalXp={45}
        level={1}
      />,
    );
    expect(screen.getByRole("heading", { name: "¡Buen trabajo, Star!" })).toBeVisible();
    expect(screen.getByText("45 XP", { selector: ".big-xp" })).toBeVisible();
    expect(screen.getByText("Práctica").nextSibling).toHaveTextContent("+15 XP");
    expect(screen.getByText("Extra de misión").nextSibling).toHaveTextContent("+30 XP");
    expect(screen.getAllByText("(cumplido)", { exact: false })).toHaveLength(3);
    const badges = within(screen.getByRole("region", { name: "Insignias nuevas" }));
    expect(badges.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Mission Complete",
      "Animal Explorer",
    ]);
    expect(screen.getByText("dog")).toBeVisible();
    expect(screen.getByText("cat")).toBeVisible();
    expect(screen.getByText(/Recuerda:/).parentElement).toHaveTextContent(summary.mission!.tip);
    expect(screen.getByRole("link", { name: "Otra misión" })).toHaveAttribute(
      "href",
      "/child/profile/missions",
    );
    expect(screen.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute(
      "href",
      "/child/profile",
    );
    expect(screen.getByRole("link", { name: "Ver mi progreso" })).toHaveAttribute(
      "href",
      "/child/profile/rewards",
    );
  });
  it("free talk has no objectives, tip or mission bonus label", () => {
    render(
      <MissionSummary
        summary={{
          ...summary,
          session: { ...summary.session, mode: "free-talk", missionCode: null },
          practiceXp: 15,
          completionRewardXp: 10,
          badgesEarned: [],
          practicedWords: [],
          mission: null,
        }}
        alias="Star"
        avatarCode="luna"
        profileId="profile"
      />,
    );
    expect(screen.queryByRole("heading", { name: "Objetivos" })).toBeNull();
    expect(screen.queryByText(/Recuerda:/)).toBeNull();
    expect(screen.queryByText("Extra de misión")).toBeNull();
    expect(screen.getByText("Extra por terminar")).toBeVisible();
    expect(screen.queryByRole("region", { name: "Insignias nuevas" })).toBeNull();
    expect(screen.getByRole("link", { name: "Otra misión" })).toBeVisible();
  });
  it("an unfinished mission shows pending objectives", () => {
    render(
      <MissionSummary
        summary={{
          ...summary,
          session: { ...summary.session, status: "abandoned", missionProgress: 33, xpEarned: 5 },
          completionRewardXp: 0,
          badgesEarned: [],
          mission: {
            ...summary.mission!,
            completed: false,
            objectives: summary.mission!.objectives.map((o, i) => ({ ...o, met: i === 0 })),
          },
        }}
        alias="Star"
        avatarCode="max"
        profileId="profile"
      />,
    );
    expect(screen.getByRole("heading", { name: "¡Gran intento, Star!" })).toBeVisible();
    expect(screen.getAllByText("(pendiente)", { exact: false })).toHaveLength(2);
    expect(screen.queryByText("Extra de misión")).toBeNull();
  });
});

describe("SessionSummaryScreen", () => {
  it("loads from the summary endpoint and rejects another profile's session", async () => {
    vi.mocked(api).mockImplementation(((path: string) =>
      path.endsWith("/summary")
        ? Promise.resolve(summary)
        : Promise.resolve(profile)) as typeof api);
    const view = render(<SessionSummaryScreen profileId="profile" sessionId="session" />);
    await screen.findByRole("heading", { name: "¡Buen trabajo, Star!" });
    expect(vi.mocked(api)).toHaveBeenCalledWith("/conversations/sessions/session/summary");
    view.unmount();
    render(<SessionSummaryScreen profileId="other" sessionId="session" />);
    await screen.findByRole("alert");
    expect(screen.queryByRole("heading", { name: /Buen trabajo/ })).toBeNull();
  });
});

describe("guided-mission conversation", () => {
  function mockMission(last: MessageResponse) {
    vi.mocked(api).mockImplementation(((path: string, method?: string) => {
      if (method === "POST") return Promise.resolve(last);
      if (path.includes("turns"))
        return Promise.resolve({ items: [turn("opening", "Name an animal.")], nextCursor: null });
      if (path.includes("child-profiles")) return Promise.resolve(profile);
      return Promise.resolve(session);
    }) as typeof api);
  }
  it("renders the mission header and celebrates completion once", async () => {
    const done = { ...session, status: "completed" as const, missionProgress: 100, xpEarned: 45 };
    mockMission({
      // Server total 40 = 5 practice + 35 reward (differs on purpose from the catalogue's 30).
      childTurn: { ...turn("c", "cat", "child"), xpAwarded: 5 },
      avatarTurn: turn("a", "Wow!"),
      xpAwarded: 40,
      practicedVocabulary: ["cat"],
      awardedBadges: [],
      safety: { flagged: false },
      session: done,
    });
    const view = render(<ConversationScreen profileId="profile" sessionId="session" />);
    await waitFor(() => expect(screen.getByLabelText("Tu mensaje en inglés")).toBeEnabled());
    expect(screen.getByTestId("mission-current")).toHaveTextContent("Nombra un animal");
    expect(screen.queryByText(/Misión completada/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Tu mensaje en inglés"), { target: { value: "cat" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await screen.findByText(/¡Misión completada! \+35 XP/);
    // The completing turn announces only its practice XP; the reward has its own message.
    expect(screen.getByText("¡Buen trabajo! +5 XP")).toBeVisible();
    expect(screen.queryByText(/\+40 XP/)).toBeNull();
    expect(screen.getByRole("link", { name: "Ver resumen" })).toBeVisible();
    view.unmount();
    // Reload: a restored completed session does not repeat the celebration.
    vi.mocked(api).mockImplementation(((path: string) => {
      if (path.includes("turns"))
        return Promise.resolve({ items: [turn("opening", "Name an animal.")], nextCursor: null });
      if (path.includes("child-profiles")) return Promise.resolve(profile);
      return Promise.resolve(done);
    }) as typeof api);
    await act(async () => {
      render(<ConversationScreen profileId="profile" sessionId="session" />);
    });
    await screen.findByRole("link", { name: "Ver resumen" });
    expect(screen.queryByText(/Misión completada/)).toBeNull();
  });
});
