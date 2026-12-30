import { expect, type Page } from "@playwright/test";

export type Step = (name: string, options?: { fullPage?: boolean }) => Promise<void>;

export async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
}

export async function submitLogin(page: Page) {
  await page.getByRole("button", { name: "Entrar en la demo" }).click();
  await expect(page).toHaveURL(/\/profiles$/);
}

/** Fills the new-profile form; `createProfile` submits it. */
export async function fillProfile(page: Page, alias: string) {
  await page.getByLabel("Alias ficticio").fill(alias);
  await page.getByRole("combobox", { name: "Edad", exact: true }).selectOption("8");
}

/** Returns the URL of the new child's home. */
export async function createProfile(page: Page) {
  await page.getByRole("button", { name: "Crear perfil", exact: true }).click();
  await expect(page).toHaveURL(/\/child\/[^/]+$/);
  await expect(page.getByRole("button", { name: "Empezar Animal Adventure" })).toBeVisible();
  return page.url();
}

export async function startAnimalAdventure(page: Page) {
  await page.getByRole("button", { name: "Empezar Animal Adventure" }).click();
  await expect(page).toHaveURL(/\/sessions\/[^/]+$/);
}

export async function typeMessage(page: Page, text: string, delay: number) {
  await expect(page.getByLabel("Tu mensaje en inglés")).toBeEnabled();
  await page.getByLabel("Tu mensaje en inglés").pressSequentially(text, { delay });
}

/** Sends the typed message and waits for it and the avatar's answer. Not for blocked input. */
export async function submitMessage(page: Page, text: string) {
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(
    page.locator(".bubble.child").filter({ has: page.getByText(text, { exact: true }) }),
  ).toBeVisible();
  await expect(page.locator(".bubble.avatar").last()).toBeVisible();
}

/** Plays the latest reply with the server voice, waits for the avatar to speak and returns its audio. */
export async function playReply(page: Page) {
  const reply = page.locator(".bubble.avatar").last();
  await expect(reply.getByText("Voz: Kokoro (servidor local)")).toBeVisible();
  const audio = page.waitForResponse(/\/turns\/[^/]+\/speech$/);
  await reply.getByRole("button", { name: "Escuchar respuesta" }).click();
  const response = await audio;
  expect(response.status()).toBe(200);
  await expect(page.locator(".avatar-display.speaking")).toHaveCount(1);
  return { reply, audio: await response.body() };
}

/**
 * The scripted visit of the screenshot capture: login, child profile, mission with a correction and
 * a server voice, rewards, adult panel and provider page. Aliases only. `step` saves a PNG. The
 * video (walkthrough.spec.ts) reuses the helpers above with its own script.
 */
export async function visit(
  page: Page,
  {
    email,
    password,
    alias,
    step,
    pace,
  }: { email: string; password: string; alias: string; step: Step; pace: number },
) {
  const pause = (factor = 1) => page.waitForTimeout(pace * factor);

  await page.goto("/login");
  await expect(page.getByLabel("Correo")).toBeVisible();
  await pause();
  await step("01-login", { fullPage: false });
  await fillLogin(page, email, password);
  await submitLogin(page);
  await pause();

  await page.getByRole("link", { name: /Nuevo perfil/ }).click();
  await fillProfile(page, alias);
  await pause(0.5);
  const home = await createProfile(page);
  await pause();
  await step("02-child-home");

  await page.goto(`${home}/missions`);
  await expect(page.getByText("Animal Adventure").first()).toBeVisible();
  await pause();
  await step("03-mission-picker");

  await page.goto(home);
  await startAnimalAdventure(page);
  const send = async (text: string) => {
    await typeMessage(page, text, pace / 15);
    await pause(0.4);
    await submitMessage(page, text);
    await pause();
  };
  await send("dog");
  await send("I likes dogs");
  await expect(page.getByText("I like dogs", { exact: true })).toBeVisible();
  const { reply } = await playReply(page);
  await pause(1.5);
  await step("04-conversation-correction-voice");
  await reply.getByRole("button", { name: "Detener voz" }).click();
  await send("cat");
  await expect(page.getByRole("link", { name: "Ver resumen" })).toBeVisible();
  await pause();

  await page.goto(`${home}/rewards`);
  await expect(page.locator(".xp-block")).toContainText("XP");
  await pause(1.5);
  await step("05-rewards");

  await page.goto("/adult");
  await expect(page.getByRole("heading", { name: "Progreso por perfil" })).toBeVisible();
  await pause(1.5);
  await step("06-parent-dashboard");
  await page.locator(`a[href="/adult/profiles/${home.split("/").at(-1)}"]`).click();
  await expect(page.locator(".xp-block")).toBeVisible();
  await pause(1.5);
  await step("07-parent-profile-progress");

  await page.goto("/adult/ai-settings");
  await expect(page.locator(".provider-card").first()).toBeVisible();
  await pause(1.5);
  await step("08-ai-providers");
}
