import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { expect, test, type Page } from "@playwright/test";
// Source file, not the package: Playwright cannot take named exports from its CommonJS build.
import { reviewedSafetyResponses } from "../../../../packages/shared/src/safety-response-templates";
import { installSpeech } from "../speech-fakes";
import { installEmojiFont } from "./emoji";
import {
  createProfile,
  fillLogin,
  fillProfile,
  playReply,
  startAnimalAdventure,
  submitLogin,
  submitMessage,
  typeMessage,
} from "./journey";
import { createNarration } from "./overlay";

const email = process.env.CAPTURE_EMAIL;
const password = process.env.CAPTURE_PASSWORD;
const target = process.env.CAPTURE_VIDEO ?? "test-results/walkthrough.webm";
const base = target.replace(/\.webm$/i, "");
/** Folder with one WAV per caption, written by narrate.py. Without it the video has no voice. */
const narration = process.env.CAPTURE_NARRATION;

/** Invented aliases; a later run on the same stack takes the next free one. */
const ALIASES = ["Nube", "Brisa", "Coral", "Menta", "Trueno", "Roble", "Lima", "Duna"];
/** Obviously invented: blocked as contact data (docs/safety.md). */
const PERSONAL_DATA = "My phone number is 000 000 000";
const TYPING_MS = 70;

async function freeAlias(page: Page) {
  const used = await page.evaluate(async () => {
    const response = await fetch("/api/child-profiles", {
      headers: { "X-TalkyTown-Request": "1" },
    });
    const body = (await response.json()) as { items: { alias: string }[] };
    return body.items.map((item) => item.alias);
  });
  const alias = ALIASES.find((name) => !used.includes(name));
  if (!alias) throw new Error("No free alias left: start a fresh throwaway stack.");
  return alias;
}

test.skip(!email || !password, "Set CAPTURE_EMAIL and CAPTURE_PASSWORD (throwaway stack only).");

test("record the scripted demo video", async ({ browser, baseURL }) => {
  test.setTimeout(300_000);
  mkdirSync(dirname(target), { recursive: true });
  const size = { width: 1280, height: 800 };
  const context = await browser.newContext({
    baseURL,
    viewport: size,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    recordVideo: { dir: "test-results/video", size },
  });
  const page = await context.newPage();
  const { say, reveal, settle, avatarSpeaks, finish } = await createNarration(page, narration);
  const pause = (ms = 800) => page.waitForTimeout(ms);
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  await installSpeech(page);
  await installEmojiFont(page);
  try {
    // 1. Landing and sign-in.
    await page.goto("/");
    await pause(1500);
    await say("intro", page.getByRole("heading", { level: 1 }));
    await settle();
    await page.getByRole("link", { name: "Probar la demo" }).click();
    await expect(page.getByLabel("Contraseña")).toBeVisible();
    await fillLogin(page, email!, password!);
    await say("signIn", page.getByRole("button", { name: "Entrar en la demo" }));
    await settle();
    await submitLogin(page);

    // 2. New profile.
    const alias = await freeAlias(page);
    await page.getByRole("link", { name: /Nuevo perfil/ }).click();
    await say("alias", page.getByLabel("Alias ficticio"));
    await page.getByLabel("Alias ficticio").pressSequentially(alias, { delay: 150 });
    await say("age", page.getByRole("combobox", { name: "Edad", exact: true }));
    await fillProfile(page, alias);
    await settle();
    await createProfile(page);
    await say("home", page.getByRole("button", { name: "Empezar Animal Adventure" }));
    await settle();

    // 3. Animal Adventure, with a gentle correction.
    await startAnimalAdventure(page);
    const latest = page.locator(".bubble.avatar").last();
    const composer = page.getByLabel("Tu mensaje en inglés");
    await say("mission", latest);
    await say("firstTurn", composer);
    await typeMessage(page, "dog", TYPING_MS * 2);
    await settle();
    await pause();
    await submitMessage(page, "dog");
    await reveal(latest);
    await say("mistake", composer);
    await typeMessage(page, "I likes dogs", TYPING_MS);
    await settle();
    await pause();
    await submitMessage(page, "I likes dogs");
    const correction = page.locator(".correction-card").last();
    await expect(correction.getByText("I like dogs", { exact: true })).toBeVisible();
    // The whole bubble: what the child wrote and the suggestion below it.
    await say("correction", page.locator(".bubble.child").filter({ has: correction }));

    // 4. Server voice.
    await say("voice", latest.getByRole("button", { name: "Escuchar respuesta" }));
    await settle();
    const { reply, audio } = await playReply(page);
    writeFileSync(`${base}.avatar.wav`, audio);
    avatarSpeaks((await reply.locator("p").first().innerText()).trim(), `${base}.avatar.wav`);
    await expect(page.locator(".avatar-display.speaking")).toHaveCount(0);
    await settle();

    // 5. Personal data is blocked; the conversation goes on.
    const childTurns = await page.locator(".bubble.child").count();
    await say("safetyType", composer);
    await typeMessage(page, PERSONAL_DATA, TYPING_MS);
    await pause(1500);
    await settle();
    await page.getByRole("button", { name: "Enviar mensaje" }).click();
    await expect(latest.locator("p").first()).toHaveText(reviewedSafetyResponses.redirect["8-10"]);
    await expect(page.locator(".bubble.child")).toHaveCount(childTurns);
    await expect(page.getByText(PERSONAL_DATA)).toHaveCount(0);
    await say("safetyBlocked", latest);
    await say("safetyRedirect", latest);
    await say("resume", composer);
    await typeMessage(page, "cat", TYPING_MS * 2);
    await settle();
    await submitMessage(page, "cat");
    await expect(link("Ver resumen")).toBeVisible();
    await say("complete", page.locator(".mission-celebration"));
    await settle();

    // 6. Summary and rewards.
    await link("Ver resumen").click();
    await say("summary", page.locator(".summary-xp"));
    await say("objectives", page.locator(".summary-objectives"));
    await say("newBadges", page.locator(".summary-badges .new-badge-card").first());
    await say("words", page.locator(".word-list").last());
    await settle();
    await link("Ver mi progreso").click();
    await say("rewards", page.locator(".xp-block"));
    await say("collection", page.locator(".card-grid .talky-card").first());
    await settle();

    // 7. Adult panel: Sofia's seeded week.
    await page.getByRole("link", { name: "Adultos", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Progreso por perfil" })).toBeVisible();
    await say("adult", page.locator(".table-scroll"));
    await settle();
    await say("sofia", link("Sofia"));
    await settle();
    await link("Sofia").click();
    await say("weekly", page.locator(".weekly-summary"));
    await settle();
    await say("errors", page.locator(".improvement-card"));
    await say("fragments", page.locator(".error-patterns"));
    await settle();

    // 8. Provider settings.
    await page.getByRole("link", { name: "Configurar IA" }).first().click();
    const providers = page.locator(".provider-card");
    await expect(providers.first()).toContainText("Seleccionado para nuevas sesiones");
    await say("providers", providers.first());
    await settle();
    await expect(providers.nth(1)).toContainText("Faltan credenciales del servidor");
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await say("keys", providers.nth(1).locator(".provider-status"));
    await settle();

    // 9. Sign-out and closing card.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await say("signOut");
    await pause(1500);
    await page.getByRole("button", { name: "Salir de la demostración" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel("Contraseña")).toHaveValue("");
    await settle();
    await say("closing");
    await settle();
    await pause(3000);
    // The GIF shows the mistake and its gentle correction.
    finish(base, ["mistake", "correction"]);
  } finally {
    const video = page.video();
    await context.close();
    await video?.saveAs(target);
  }
});
