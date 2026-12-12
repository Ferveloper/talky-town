// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  missionCatalog,
  type ChildProfileResponse,
  type MissionResponse,
  type StartSessionRequest,
} from "@talkytown/shared";
import { api, ApiError } from "../lib/api";
import { pendingKey, readPending, RETENTION_MS, savePending } from "../lib/pending";
import { ChildHomeScreen, ProfilesScreen } from "../components/profiles/screens";
import { profile, progress, session } from "./adult-fixtures";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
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
const other: ChildProfileResponse = {
  ...profile,
  id: "other-profile",
  alias: "Max Fan",
  avatarCode: "max",
  xpTotal: 10,
  gamificationLevel: 1,
  streakDays: 1,
};
const recommended = missions.find((m) => !progress.completedMissionCodes.includes(m.code))!;
const requestId = "00000000-0000-4000-8000-0000000000aa";

function homeApi(overrides: Record<string, unknown> = {}) {
  return ((path: string, method?: string) => {
    if (path in overrides) {
      const value = overrides[path];
      return typeof value === "function" ? (value as () => unknown)() : Promise.resolve(value);
    }
    if (method === "POST") return Promise.resolve({ session, opening: null });
    if (path === "/child-profiles/profile") return Promise.resolve(profile);
    if (path === "/child-profiles/profile/progress") return Promise.resolve(progress);
    if (path === "/child-profiles/profile/missions") return Promise.resolve({ items: missions });
    return Promise.reject(new Error(`unexpected ${path}`));
  }) as typeof api;
}
function posts() {
  return vi.mocked(api).mock.calls.filter((call) => call[1] === "POST");
}

beforeEach(() => {
  vi.mocked(api).mockReset();
  navigation.push.mockClear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ProfilesScreen", () => {
  it("shows a loading state and then lets the adult choose an existing profile", async () => {
    let resolve!: (value: unknown) => void;
    vi.mocked(api).mockReturnValue(new Promise((r) => (resolve = r)) as never);
    render(<ProfilesScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "¿Quién va a practicar?" })).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Preparando tu aventura…");
    await act(async () => resolve({ items: [profile, other] }));
    const choose = screen.getByRole("link", { name: /Sofía/ });
    expect(choose).toHaveAttribute("href", "/child/profile");
    expect(within(choose).getByText("Nivel 3 · 120 XP")).toBeVisible();
    expect(within(choose).getByText("3 días de racha")).toBeVisible();
    expect(screen.getByRole("link", { name: /Max Fan/ })).toHaveAttribute(
      "href",
      "/child/other-profile",
    );
    expect(screen.getByRole("link", { name: /Nuevo perfil/ })).toHaveAttribute(
      "href",
      "/profiles/new",
    );
    expect(screen.getByText(/comparten perfiles y progreso/)).toBeVisible();
    expect(api).toHaveBeenCalledWith("/child-profiles");
  });

  it("still offers to create a profile when there are none", async () => {
    vi.mocked(api).mockResolvedValue({ items: [] });
    render(<ProfilesScreen />);
    expect(await screen.findByRole("link", { name: /Nuevo perfil/ })).toBeVisible();
    expect(screen.queryByRole("link", { name: /Vamos a jugar/ })).toBeNull();
  });

  it("shows a friendly error and reloads on retry", async () => {
    vi.mocked(api).mockRejectedValueOnce(new ApiError(503, { code: "BACKEND_UNAVAILABLE" }));
    render(<ProfilesScreen />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("No podemos conectar con TalkyTown");
    expect(alert).not.toHaveTextContent("BACKEND_UNAVAILABLE");
    vi.mocked(api).mockResolvedValueOnce({ items: [profile] });
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("link", { name: /Sofía/ })).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(api).toHaveBeenCalledTimes(2);
  });
});

describe("ChildHomeScreen", () => {
  it("greets the child with level, streak and the next mission", async () => {
    vi.mocked(api).mockImplementation(homeApi());
    render(<ChildHomeScreen profileId="profile" />);
    expect(screen.getByRole("status")).toHaveTextContent("Preparando tu aventura…");
    expect(await screen.findByRole("heading", { level: 1, name: "¡Hola, Sofía!" })).toBeVisible();
    expect(screen.getByText("Nivel 3")).toBeVisible();
    expect(screen.getByText("3 días de racha")).toBeVisible();
    expect(screen.getByRole("link", { name: "Mis recompensas" })).toHaveAttribute(
      "href",
      "/child/profile/rewards",
    );
    expect(screen.getByRole("link", { name: "← Cambiar perfil" })).toHaveAttribute(
      "href",
      "/profiles",
    );
    expect(screen.getByRole("heading", { name: "Tu próxima misión" })).toBeVisible();
    expect(screen.getByRole("heading", { name: recommended.title })).toBeVisible();
    expect(screen.getByRole("link", { name: "Ir a una misión →" })).toHaveAttribute(
      "href",
      "/child/profile/missions",
    );
  });

  it("starts free conversation once, keeps the pending attempt until success and navigates", async () => {
    let resolve!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(
      homeApi({ "/conversations/sessions": () => new Promise((r) => (resolve = r)) }),
    );
    render(<ChildHomeScreen profileId="profile" />);
    const free = await screen.findByRole("button", { name: "Conversación libre" });
    fireEvent.click(free);
    fireEvent.click(free);
    expect(posts()).toHaveLength(1);
    const [path, , body] = posts()[0]!;
    expect(path).toBe("/conversations/sessions");
    expect(body).toMatchObject({ childProfileId: "profile", mode: "free-talk" });
    expect(body).not.toHaveProperty("missionCode");
    expect((body as StartSessionRequest).requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(readPending(sessionStorage, "adult", "profile", "start")?.kind).toBe("start");
    expect(screen.getByRole("button", { name: "Conversación libre" })).toBeDisabled();
    await act(async () => resolve({ session, opening: null }));
    expect(navigation.push).toHaveBeenCalledWith("/child/profile/sessions/session");
    expect(readPending(sessionStorage, "adult", "profile", "start")).toBeNull();
  });

  it("starts the recommended mission as a guided mission", async () => {
    vi.mocked(api).mockImplementation(homeApi());
    render(<ChildHomeScreen profileId="profile" />);
    fireEvent.click(await screen.findByRole("button", { name: `Empezar ${recommended.title}` }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(posts()[0]![2]).toMatchObject({
      childProfileId: "profile",
      mode: "guided-mission",
      missionCode: recommended.code,
    });
  });

  it("keeps the same attempt after a failed start and recovers it explicitly", async () => {
    vi.mocked(api).mockImplementation(
      homeApi({
        "/conversations/sessions": () =>
          Promise.reject(new ApiError(504, { code: "BACKEND_TIMEOUT" })),
      }),
    );
    render(<ChildHomeScreen profileId="profile" />);
    fireEvent.click(await screen.findByRole("button", { name: "Conversación libre" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La respuesta tardó demasiado");
    expect(screen.getByText(/inicio de conversación pendiente/)).toBeVisible();
    expect(navigation.push).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Conversación libre" })).toBeDisabled();
    const first = posts()[0]![2];

    vi.mocked(api).mockImplementation(homeApi());
    fireEvent.click(screen.getByRole("button", { name: "Recuperar conversación" }));
    await waitFor(() =>
      expect(navigation.push).toHaveBeenCalledWith("/child/profile/sessions/session"),
    );
    expect(posts()[0]![2]).toEqual(first);
    expect(readPending(sessionStorage, "adult", "profile", "start")).toBeNull();
  });

  it("drops the pending attempt and explains when the adult session expired", async () => {
    vi.mocked(api).mockImplementation(
      homeApi({
        "/conversations/sessions": () =>
          Promise.reject(new ApiError(401, { code: "UNAUTHORIZED" })),
      }),
    );
    render(<ChildHomeScreen profileId="profile" />);
    fireEvent.click(await screen.findByRole("button", { name: "Conversación libre" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La sesión de adulto ha caducado");
    expect(screen.queryByText(/inicio de conversación pendiente/)).toBeNull();
    expect(readPending(sessionStorage, "adult", "profile", "start")).toBeNull();
  });

  it("restores a pending start from this tab and expires its text at the deadline", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));
    savePending({
      version: 1,
      owner: "adult",
      profile: "profile",
      session: "start",
      createdAt: Date.now(),
      kind: "start",
      payload: { requestId, childProfileId: "profile", mode: "free-talk" },
    });
    vi.mocked(api).mockImplementation(homeApi());
    render(<ChildHomeScreen profileId="profile" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole("button", { name: "Recuperar conversación" })).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RETENTION_MS);
    });
    expect(screen.getByText(/El intento pendiente caducó/)).toBeVisible();
    expect(screen.getByRole("link", { name: /animal-adventure · completed/ })).toHaveAttribute(
      "href",
      "/child/profile/sessions/session",
    );
    expect(
      sessionStorage.getItem(pendingKey({ owner: "adult", profile: "profile", session: "start" })),
    ).not.toContain("free-talk");
    fireEvent.click(screen.getByRole("button", { name: "He revisado las conversaciones" }));
    expect(screen.queryByText(/El intento pendiente caducó/)).toBeNull();
    expect(readPending(sessionStorage, "adult", "profile", "start")).toBeNull();
  });

  it("lists every mission and marks completed ones on the missions page", async () => {
    vi.mocked(api).mockImplementation(homeApi());
    render(<ChildHomeScreen profileId="profile" missionsOnly />);
    expect(await screen.findByRole("heading", { level: 1, name: "Elige tu misión" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "¡Hola, Sofía!" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Empezar / })).toHaveLength(missions.length);
    expect(screen.getAllByText("Completada")).toHaveLength(progress.completedMissionCodes.length);
    fireEvent.click(screen.getByRole("button", { name: `Empezar ${missions[0]!.title}` }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0]![2]).toMatchObject({
      mode: "guided-mission",
      missionCode: missions[0]!.code,
    });
  });

  it("falls back to free conversation when no mission is available", async () => {
    vi.mocked(api).mockImplementation(
      homeApi({ "/child-profiles/profile/missions": { items: [] } }),
    );
    render(<ChildHomeScreen profileId="profile" />);
    expect(await screen.findByText(/No hay misiones disponibles para este perfil/)).toBeVisible();
    expect(screen.queryByRole("link", { name: "Ir a una misión →" })).toBeNull();
    expect(screen.getByRole("button", { name: "Conversación libre" })).toBeEnabled();
  });

  it("congratulates a child who completed every mission", async () => {
    vi.mocked(api).mockImplementation(
      homeApi({
        "/child-profiles/profile/progress": {
          ...progress,
          completedMissionCodes: missions.map((m) => m.code),
        },
      }),
    );
    render(<ChildHomeScreen profileId="profile" />);
    expect(await screen.findByText(/Has completado todas tus misiones/)).toBeVisible();
  });

  it("shows a friendly error with retry when the profile cannot load", async () => {
    vi.mocked(api).mockImplementation(
      homeApi({
        "/child-profiles/profile": () =>
          Promise.reject(new ApiError(404, { code: "RESOURCE_NOT_FOUND" })),
      }),
    );
    render(<ChildHomeScreen profileId="profile" />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("No se pudo completar la operación");
    expect(alert).not.toHaveTextContent("RESOURCE_NOT_FOUND");
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    vi.mocked(api).mockImplementation(homeApi());
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { level: 1, name: "¡Hola, Sofía!" })).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("warns when the browser cannot store the retry attempt but still starts", async () => {
    vi.mocked(api).mockImplementation(homeApi());
    render(<ChildHomeScreen profileId="profile" />);
    const free = await screen.findByRole("button", { name: "Conversación libre" });
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    fireEvent.click(free);
    expect(await screen.findByText(/no permite guardar el intento/)).toBeVisible();
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    blocked.mockRestore();
  });
});
