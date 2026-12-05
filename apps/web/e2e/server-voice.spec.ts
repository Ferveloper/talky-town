import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createProfile, startFree, send } from "./helpers";
import { installSpeech } from "./speech-fakes";

// Loopback-only control endpoint of scripts/e2e-speech.cjs (the apps/speech stand-in).
const SPEECH = "http://127.0.0.1:3102/__state";
type SpeechState = { requests: Record<string, unknown>[] };
const configure = (request: APIRequestContext, state: Record<string, unknown>) =>
  request.post(SPEECH, { data: state });
const nav = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name });
const sidecar = async (request: APIRequestContext) =>
  (await (await request.get(SPEECH)).json()) as SpeechState;

test.afterEach(async ({ request }) => {
  await configure(request, {});
});

test("server voices speak stored replies by identifier with replay, stop and adult choice", async ({
  page,
  request,
}) => {
  await configure(request, { ready: ["kokoro", "edge"] });
  await installSpeech(page);
  await createProfile(page);
  await startFree(page);
  await send(page, "I like dogs");
  const reply = page.locator(".bubble.avatar").last();
  await expect(reply.getByText("Voz: Kokoro (servidor local)")).toBeVisible();
  const audio = page.waitForResponse(/\/turns\/[^/]+\/speech$/);
  await reply.getByRole("button", { name: "Escuchar respuesta" }).click();
  const response = await audio;
  expect(response.headers()["content-type"]).toBe("audio/wav");
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.request().postDataJSON()).toEqual({ provider: "kokoro" });
  await expect(page.locator(".avatar-display.speaking")).toHaveCount(1);
  await reply.getByRole("button", { name: "Detener voz" }).click();
  await expect(page.locator(".avatar-display.speaking")).toHaveCount(0);

  // Replay reuses in-memory audio: no second synthesis request.
  await reply.getByRole("button", { name: "Volver a escuchar respuesta" }).click();
  await expect(page.locator(".avatar-display.speaking")).toHaveCount(1);
  await expect(page.locator(".avatar-display.speaking")).toHaveCount(0, { timeout: 10000 });
  const first = await sidecar(request);
  expect(first.requests).toHaveLength(1);
  expect(first.requests[0]).toMatchObject({ provider: "kokoro", locale: "en", avatar: "luna" });
  expect(await page.evaluate(() => window.speechTest.utterances)).toHaveLength(0);
  expect(
    await page.evaluate(() =>
      [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((key) =>
        /speech|audio|voice/i.test(key),
      ),
    ),
  ).toEqual([]);

  // The online voice is never automatic: it needs the informed adult choice.
  const conversation = page.url();
  await nav(page, "Adultos").click();
  const online = page.getByRole("radio", { name: /Microsoft Edge online/ });
  await expect(online).toBeEnabled();
  await expect(online).not.toBeChecked();
  await expect(page.getByRole("radio", { name: /Pocket TTS/ })).toBeDisabled();
  await online.check();
  await nav(page, "Perfiles").click();
  await page.goto(conversation);
  // A full navigation remounts the shell: the ephemeral choice is gone.
  await expect(
    page.locator(".bubble.avatar").last().getByText("Voz: Kokoro (servidor local)"),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("adult online choice applies within the tab and leaving the screen stops server audio", async ({
  page,
  request,
}) => {
  await configure(request, { ready: ["kokoro", "edge"], delayMs: 300 });
  await installSpeech(page);
  await createProfile(page);
  await nav(page, "Adultos").click();
  await page.getByRole("radio", { name: /Microsoft Edge online/ }).check();
  // Client-side history navigation keeps the authenticated shell (and its memory) mounted.
  await page.goBack();
  await startFree(page);
  const opening = page.locator(".bubble.avatar").first();
  await expect(opening.getByText("Voz: Microsoft Edge online")).toBeVisible();
  await opening.getByRole("button", { name: "Escuchar respuesta" }).click();
  await expect(page.locator(".avatar-display.speaking")).toHaveCount(1);
  await page.getByRole("link", { name: "Mi rincón" }).click();
  await expect(page.locator(".avatar-display.speaking")).toHaveCount(0);
  expect((await sidecar(request)).requests.map((item) => item.provider)).toEqual(["edge"]);
});

test("failed server voice degrades to local browser voice, never to the cloud", async ({
  page,
  request,
}) => {
  await configure(request, { ready: ["kokoro", "edge"], fail: "PROVIDER_NOT_READY" });
  await installSpeech(page);
  await createProfile(page);
  await startFree(page);
  const opening = page.locator(".bubble.avatar").first();
  await opening.getByRole("button", { name: "Escuchar respuesta" }).click();
  await expect(opening.getByRole("status")).toHaveText(/La voz mejorada falló/);
  await expect(opening.getByText("Voz: voz local del navegador")).toBeVisible();
  await opening.getByRole("button", { name: "Volver a escuchar respuesta" }).click();
  await page.evaluate(() => window.speechTest.audioStart());
  await expect(page.locator(".avatar-display.speaking")).toHaveCount(1);
  expect(await page.evaluate(() => window.speechTest.utterances.length)).toBe(1);
  expect((await sidecar(request)).requests.map((item) => item.provider)).toEqual(["kokoro"]);
});
