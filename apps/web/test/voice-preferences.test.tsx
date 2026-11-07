// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import type { AdultIdentity } from "@talkytown/shared";
import { AppShell } from "../components/layout/app-shell";
import { VoicePreferences } from "../components/parent/voice-preferences";
import { clearBrowserSession } from "../lib/pending";
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
afterEach(cleanup);
it("requires explicit adult selection and forgets it on identity change, logout and remount", () => {
  const adult = { id: "adult-a" } as AdultIdentity;
  const view = render(
    <AppShell adult={adult}>
      <VoicePreferences />
    </AppShell>,
  );
  const remote = () => screen.getByRole("radio", { name: /Permitir servicio/ });
  expect(remote()).not.toBeChecked();
  fireEvent.click(remote());
  expect(remote()).toBeChecked();
  view.rerender(
    <AppShell adult={{ ...adult, id: "adult-b" }}>
      <VoicePreferences />
    </AppShell>,
  );
  expect(remote()).not.toBeChecked();
  view.rerender(
    <AppShell adult={adult}>
      <VoicePreferences />
    </AppShell>,
  );
  expect(remote()).not.toBeChecked();
  fireEvent.click(remote());
  act(() => clearBrowserSession());
  expect(remote()).not.toBeChecked();
  fireEvent.click(remote());
  view.unmount();
  render(
    <AppShell adult={adult}>
      <VoicePreferences />
    </AppShell>,
  );
  expect(remote()).not.toBeChecked();
});
it("offers server voices by availability and forgets the online choice like recognition", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            items: [
              {
                provider: "kokoro",
                processing: "local",
                status: "ready",
                locales: ["en", "es"],
                attribution: null,
              },
              {
                provider: "edge",
                processing: "cloud",
                status: "ready",
                locales: ["en", "es"],
                attribution: null,
              },
            ],
          }),
          { headers: { "Content-Type": "application/json" } },
        ),
    ),
  );
  const adult = { id: "adult-a" } as AdultIdentity;
  const view = render(
    <AppShell adult={adult}>
      <VoicePreferences />
    </AppShell>,
  );
  const auto = () => screen.getByRole("radio", { name: /Automática/ });
  const edge = () => screen.getByRole("radio", { name: /Microsoft Edge online/ });
  const pocket = () => screen.getByRole("radio", { name: /Pocket TTS/ });
  expect(auto()).toBeChecked();
  await waitFor(() => expect(pocket()).toBeDisabled());
  expect(screen.getByText(/Pocket TTS.*no disponible en este servidor/)).toBeInTheDocument();
  expect(edge()).toBeEnabled();
  expect(edge()).not.toBeChecked();
  expect(screen.getByText(/sale del servidor hacia Microsoft/)).toBeInTheDocument();
  fireEvent.click(edge());
  expect(edge()).toBeChecked();
  view.rerender(
    <AppShell adult={{ ...adult, id: "adult-b" }}>
      <VoicePreferences />
    </AppShell>,
  );
  expect(auto()).toBeChecked();
  fireEvent.click(edge());
  act(() => clearBrowserSession());
  expect(auto()).toBeChecked();
  vi.unstubAllGlobals();
});
