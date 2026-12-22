// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../lib/api";
import { PENDING_KEY } from "../lib/pending";
import { LandingScreen, LoginScreen, SafetyScreen } from "../components/safety/public-screens";

const navigation = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  api: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
  navigation.replace.mockClear();
  navigation.refresh.mockClear();
  sessionStorage.clear();
});
afterEach(cleanup);

describe("LandingScreen", () => {
  it("presents the product, the demo notice and the entry points", () => {
    render(<LandingScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: /Pequeñas palabras\.\s*Grandes aventuras\./ }),
    ).toBeVisible();
    expect(screen.getByText(/Para\s+exploradores de 5 a 12 años/)).toBeVisible();
    expect(screen.getByRole("link", { name: /Probar la demo/ })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
    expect(screen.getAllByRole("link", { name: /Uso seguro|Guía de uso seguro/ })).toHaveLength(2);
    for (const link of screen.getAllByRole("link", { name: /Uso seguro|Guía de uso seguro/ }))
      expect(link).toHaveAttribute("href", "/safety");
    expect(screen.getByRole("main")).toBeVisible();
    expect(screen.getByText(/visibles para otros visitantes de la demo/)).toBeVisible();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Misiones a tu ritmo",
      "Aprender conversando",
      "Una demo acompañada",
    ]);
  });
});

describe("SafetyScreen", () => {
  it("explains the child rules and the adult limits without asking for personal data", () => {
    render(<SafetyScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Una aventura acompañada" }),
    ).toBeVisible();
    expect(screen.getByRole("heading", { name: "Para pequeños exploradores" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Para adultos" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Micrófono y voz" })).toBeVisible();
    expect(screen.getByText(/No compartas tu nombre\s+completo/)).toBeVisible();
    expect(screen.getByText(/TalkyTown no guarda grabaciones/)).toBeVisible();
    expect(screen.getByText(/funciona sin claves con Mock/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Entrar en la demo" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("LoginScreen", () => {
  it("explains the shared demo account and clears leftover browser state on mount", () => {
    sessionStorage.setItem(PENDING_KEY, "stale child text");
    render(<LoginScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Entra a la aventura" })).toBeVisible();
    expect(screen.getByText(/Esta cuenta de adulto es compartida/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Lee la guía de uso seguro" })).toHaveAttribute(
      "href",
      "/safety",
    );
    expect(sessionStorage.length).toBe(0);
    expect(api).not.toHaveBeenCalled();
  });

  it("starts the demo once and navigates to profiles", async () => {
    let resolve!: (value: unknown) => void;
    vi.mocked(api).mockReturnValue(new Promise((r) => (resolve = r)) as never);
    render(<LoginScreen />);
    const button = screen.getByRole("button", { name: "Entrar en la demo" });
    fireEvent.click(button);
    expect(await screen.findByRole("button", { name: "Entrando…" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Entrando…" }));
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith("/auth/demo", "POST");
    resolve({ user: { id: "adult" } });
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/profiles"));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
  });

  it("shows a friendly alert on failure, stays on the page and allows another attempt", async () => {
    vi.mocked(api).mockRejectedValueOnce(new ApiError(403, { code: "DEMO_AUTH_DISABLED" }));
    render(<LoginScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Entrar en la demo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "La demostración está desactivada en este entorno.",
    );
    expect(navigation.replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Entrar en la demo" })).toBeEnabled();

    vi.mocked(api).mockResolvedValueOnce({ user: { id: "adult" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar en la demo" }));
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/profiles"));
    expect(api).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("falls back to a generic message for an unknown error", async () => {
    vi.mocked(api).mockRejectedValueOnce(new ApiError(500, { code: "SOMETHING_ELSE" }));
    render(<LoginScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Entrar en la demo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo completar la operación. Vuelve a intentarlo.",
    );
    expect(screen.getByRole("alert")).not.toHaveTextContent("SOMETHING_ELSE");
  });
});

describe("LoginScreen in password mode", () => {
  const fill = (email: string, password: string) => {
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: email } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: password } });
  };

  it("asks for the shared credentials instead of offering the one-click entry", () => {
    render(<LoginScreen mode="password" />);
    expect(screen.getByLabelText("Correo")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("Contraseña")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByText(/Esta demostración es privada/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Entrar en la demo" })).toHaveAttribute(
      "type",
      "submit",
    );
    expect(api).not.toHaveBeenCalled();
  });

  it("keeps the open mode button when no mode is given", () => {
    render(<LoginScreen />);
    expect(screen.queryByLabelText("Contraseña")).toBeNull();
  });

  it("sends the credentials once and navigates to profiles", async () => {
    let resolve!: (value: unknown) => void;
    vi.mocked(api).mockReturnValue(new Promise((r) => (resolve = r)) as never);
    render(<LoginScreen mode="password" />);
    fill(" evaluator@talkytown.local ", "Sunny-Meadow-42");
    const form = screen.getByRole("button", { name: "Entrar en la demo" });
    fireEvent.click(form);
    expect(await screen.findByRole("button", { name: "Entrando…" })).toBeDisabled();
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith("/auth/demo", "POST", {
      email: "evaluator@talkytown.local",
      password: "Sunny-Meadow-42",
    });
    resolve({ user: { id: "adult" } });
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/profiles"));
  });

  it("shows a generic message for wrong credentials and clears only the password", async () => {
    vi.mocked(api).mockRejectedValueOnce(new ApiError(401, { code: "INVALID_CREDENTIALS" }));
    render(<LoginScreen mode="password" />);
    fill("evaluator@talkytown.local", "nope");
    fireEvent.click(screen.getByRole("button", { name: "Entrar en la demo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "El correo o la contraseña no coinciden. Revisa los datos que te compartieron.",
    );
    expect(screen.getByLabelText("Contraseña")).toHaveValue("");
    expect(screen.getByLabelText("Correo")).toHaveValue("evaluator@talkytown.local");
    expect(screen.getByRole("button", { name: "Entrar en la demo" })).toBeEnabled();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("shows a friendly retry message when the API rate-limits the login", async () => {
    vi.mocked(api).mockRejectedValueOnce(new ApiError(429, { code: "RATE_LIMITED" }));
    render(<LoginScreen mode="password" />);
    fill("evaluator@talkytown.local", "pw");
    fireEvent.click(screen.getByRole("button", { name: "Entrar en la demo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Demasiadas peticiones seguidas. Espera un minuto y vuelve a intentarlo.",
    );
    expect(screen.getByRole("button", { name: "Entrar en la demo" })).toBeEnabled();
  });

  it("also explains the rate limit in open mode", async () => {
    vi.mocked(api).mockRejectedValueOnce(new ApiError(429, { code: "RATE_LIMITED" }));
    render(<LoginScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Entrar en la demo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Espera un minuto");
  });
});
