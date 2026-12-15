// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProviderCatalogResponse } from "@talkytown/shared";
import { api, ApiError } from "../lib/api";
import {
  ProviderSettingsScreen,
  ProviderStatusCard,
} from "../components/providers/provider-settings";

vi.mock("../lib/api", async (original) => ({
  ...(await original<typeof import("../lib/api")>()),
  api: vi.fn(),
}));

const catalog: ProviderCatalogResponse = {
  activeProvider: "mock",
  items: [
    {
      providerType: "mock",
      baseUrl: null,
      model: null,
      active: true,
      configured: true,
      credentialsConfigured: false,
      executable: true,
      activatable: true,
    },
    {
      providerType: "openai-compatible-cloud",
      baseUrl: "https://llm.example/v1",
      model: "model-a",
      active: false,
      configured: true,
      credentialsConfigured: true,
      executable: true,
      activatable: true,
    },
    {
      providerType: "local-openai-compatible",
      baseUrl: null,
      model: null,
      active: false,
      configured: false,
      credentialsConfigured: false,
      executable: false,
      activatable: false,
    },
  ],
};
const cloud = "openai-compatible-cloud";
const local = "local-openai-compatible";
let current: ProviderCatalogResponse;

function mutations() {
  return vi.mocked(api).mock.calls.filter((call) => call[1] === "PUT" || call[1] === "POST");
}
function card(title: string) {
  return screen.getByRole("heading", { level: 2, name: title }).closest("section")!;
}

beforeEach(() => {
  current = structuredClone(catalog);
  vi.mocked(api).mockReset();
  vi.mocked(api).mockImplementation((async (path: string, method?: string, body?: unknown) => {
    if (path === "/ai-providers") return structuredClone(current);
    if (path.endsWith("/config") && method === "PUT") {
      const item = current.items.find((i) => path.includes(i.providerType))!;
      Object.assign(item, body);
      return item;
    }
    if (path === "/ai-providers/active" && method === "PUT") {
      const type = (body as { providerType: ProviderCatalogResponse["activeProvider"] })
        .providerType;
      current.activeProvider = type;
      for (const item of current.items) item.active = item.providerType === type;
      return {};
    }
    if (path.endsWith("/test") && method === "POST")
      return { providerType: path.split("/")[2], model: "model-a", available: true, latencyMs: 42 };
    throw new Error(`unexpected ${method} ${path}`);
  }) as typeof api);
});
afterEach(cleanup);

describe("ProviderSettings", () => {
  it("loads the catalog without writing, testing or activating anything", async () => {
    render(<ProviderSettingsScreen />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Configurar el acompañante IA" }),
    ).toBeVisible();
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith("/ai-providers");
    expect(mutations()).toHaveLength(0);
    expect(screen.getByLabelText("Elegir proveedor")).toHaveValue("mock");
    expect(
      within(card("Mock · demo sin claves")).getByText("No necesita credenciales"),
    ).toBeVisible();
    expect(within(card("Nube compatible con OpenAI")).getByText("Sin seleccionar")).toBeVisible();
    expect(
      within(card("Servidor local compatible con OpenAI")).getByText("Necesita configuración"),
    ).toBeVisible();
    expect(
      screen.getAllByText("Disponibilidad sin comprobar para esta configuración."),
    ).toHaveLength(3);
    expect(screen.getAllByText(/Guardar no activa el proveedor/)).toHaveLength(3);
    expect(screen.getByRole("link", { name: "← Zona de adultos" })).toHaveAttribute(
      "href",
      "/adult",
    );
  });

  it("keeps an edit made before the card's mount effects have run", async () => {
    // Reproduces a CI race: the adult edits the model after the card is in the DOM but before
    // React has flushed its passive effects. A native event keeps act() from flushing them first.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const previous = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    try {
      const edited = new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          const input = container.querySelector<HTMLInputElement>(
            `input[aria-label="Modelo de ${cloud}"]`,
          );
          if (!input) return;
          observer.disconnect();
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
            input,
            "model-b",
          );
          input.dispatchEvent(new Event("input", { bubbles: true }));
          resolve();
        });
        observer.observe(container, { childList: true, subtree: true });
      });
      root.render(
        <ProviderStatusCard
          item={catalog.items[1]!}
          busy={false}
          onSave={vi.fn()}
          onTest={vi.fn()}
        />,
      );
      await edited;
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(within(container).getByLabelText(`Modelo de ${cloud}`)).toHaveValue("model-b");
      expect(
        within(container).getByRole("button", { name: "Guardar configuración" }),
      ).toBeEnabled();
    } finally {
      root.unmount();
      container.remove();
      env.IS_REACT_ACT_ENVIRONMENT = previous;
    }
  });

  it("saves a configuration without activating or testing it", async () => {
    render(<ProviderSettingsScreen />);
    await screen.findByRole("heading", { name: "Nube compatible con OpenAI" });
    const section = card("Nube compatible con OpenAI");
    const save = within(section).getByRole("button", { name: "Guardar configuración" });
    const test = within(section).getByRole("button", { name: /^Probar / });
    expect(save).toBeDisabled();
    expect(test).toBeEnabled();
    fireEvent.change(screen.getByLabelText(`Modelo de ${cloud}`), { target: { value: "model-b" } });
    expect(save).toBeEnabled();
    expect(test).toBeDisabled();
    fireEvent.click(save);
    expect(await screen.findByText(/La selección del proveedor no ha cambiado/)).toBeVisible();
    expect(mutations()).toEqual([
      [
        `/ai-providers/${cloud}/config`,
        "PUT",
        { baseUrl: "https://llm.example/v1", model: "model-b" },
      ],
    ]);
    expect(screen.getByLabelText("Elegir proveedor")).toHaveValue("mock");
    expect(
      within(card("Mock · demo sin claves")).getByText("Seleccionado para nuevas sesiones"),
    ).toBeVisible();
    await waitFor(() =>
      expect(within(section).getByRole("button", { name: /^Probar / })).toBeEnabled(),
    );
    expect(
      within(section).getByText("Disponibilidad sin comprobar para esta configuración."),
    ).toBeVisible();
  });

  it("tests a provider explicitly without saving or changing the selection", async () => {
    render(<ProviderSettingsScreen />);
    await screen.findByRole("heading", { name: "Nube compatible con OpenAI" });
    const section = card("Nube compatible con OpenAI");
    fireEvent.click(within(section).getByRole("button", { name: /^Probar / }));
    expect(
      await screen.findByText(/Prueba completada\. No se ha activado el proveedor/),
    ).toBeVisible();
    expect(mutations()).toEqual([[`/ai-providers/${cloud}/test`, "POST"]]);
    expect(
      within(section).getByText("Disponible en la última prueba: model-a · 42 ms"),
    ).toBeVisible();
    expect(screen.getByLabelText("Elegir proveedor")).toHaveValue("mock");
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("activates only the selected provider, and only when it is activatable", async () => {
    render(<ProviderSettingsScreen />);
    await screen.findByRole("heading", { name: "Nube compatible con OpenAI" });
    const activate = screen.getByRole("button", { name: "Activar para nuevas conversaciones" });
    fireEvent.change(screen.getByLabelText("Elegir proveedor"), { target: { value: local } });
    expect(activate).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Elegir proveedor"), { target: { value: cloud } });
    expect(activate).toBeEnabled();
    expect(mutations()).toHaveLength(0);
    fireEvent.click(activate);
    expect(await screen.findByText(/Proveedor activado para conversaciones nuevas/)).toBeVisible();
    expect(mutations()).toEqual([["/ai-providers/active", "PUT", { providerType: cloud }]]);
    await waitFor(() =>
      expect(
        within(card("Nube compatible con OpenAI")).getByText("Seleccionado para nuevas sesiones"),
      ).toBeVisible(),
    );
    expect(screen.getByLabelText("Elegir proveedor")).toHaveValue(cloud);
  });

  it("surfaces a friendly provider error and keeps the selection unchanged", async () => {
    render(<ProviderSettingsScreen />);
    await screen.findByRole("heading", { name: "Nube compatible con OpenAI" });
    vi.mocked(api).mockRejectedValueOnce(
      new ApiError(502, { code: "PROVIDER_AUTHENTICATION_FAILED" }),
    );
    fireEvent.click(
      within(card("Nube compatible con OpenAI")).getByRole("button", { name: /^Probar / }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("El servidor no pudo autenticar el proveedor");
    expect(alert).not.toHaveTextContent("PROVIDER_AUTHENTICATION_FAILED");
    expect(screen.queryByText(/Prueba completada/)).toBeNull();
    expect(screen.getByLabelText("Elegir proveedor")).toHaveValue("mock");
  });

  it("explains an unusable selection and offers a retry when the catalog fails to load", async () => {
    vi.mocked(api).mockReset();
    vi.mocked(api).mockRejectedValueOnce(new ApiError(503, { code: "BACKEND_UNAVAILABLE" }));
    render(<ProviderSettingsScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No podemos conectar con TalkyTown");
    vi.mocked(api).mockResolvedValueOnce({
      ...structuredClone(catalog),
      activeProvider: null,
      selectionError: "proveedor retirado",
    });
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(
      await screen.findByText(/No hay una selección utilizable: proveedor retirado/),
    ).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mutations()).toHaveLength(0);
  });
});
