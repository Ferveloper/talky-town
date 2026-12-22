import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { test } from "@playwright/test";
import { installSpeech } from "../speech-fakes";
import { installEmojiFont } from "./emoji";
import { visit } from "./journey";

const email = process.env.CAPTURE_EMAIL;
const password = process.env.CAPTURE_PASSWORD;
const target = process.env.CAPTURE_VIDEO ?? "test-results/walkthrough.webm";

test.skip(!email || !password, "Set CAPTURE_EMAIL and CAPTURE_PASSWORD (throwaway stack only).");

test("record the scripted walkthrough", async ({ browser, baseURL }) => {
  test.setTimeout(240_000);
  mkdirSync(dirname(target), { recursive: true });
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: "test-results/video", size: { width: 1280, height: 800 } },
  });
  const page = await context.newPage();
  await installSpeech(page);
  await installEmojiFont(page);
  try {
    await visit(page, {
      email: email!,
      password: password!,
      alias: "Nube",
      pace: 1400,
      step: async () => {},
    });
  } finally {
    const video = page.video();
    await context.close();
    await video?.saveAs(target);
  }
});
