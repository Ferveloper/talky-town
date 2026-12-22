import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { installSpeech } from "../speech-fakes";
import { installEmojiFont } from "./emoji";
import { visit } from "./journey";

const email = process.env.CAPTURE_EMAIL;
const password = process.env.CAPTURE_PASSWORD;
const out = process.env.CAPTURE_DIR ?? "docs/screenshots";

test.skip(!email || !password, "Set CAPTURE_EMAIL and CAPTURE_PASSWORD (throwaway stack only).");

test("capture the screenshots", async ({ page }, info) => {
  test.setTimeout(180_000);
  mkdirSync(out, { recursive: true });
  await installSpeech(page);
  await installEmojiFont(page);
  const mobile = info.project.name === "mobile";
  await visit(page, {
    email: email!,
    password: password!,
    alias: mobile ? "Cometa" : "Estrella",
    pace: 400,
    step: async (name, options) => {
      // Lets entrance animations settle; Playwright also disables CSS animations.
      await page.waitForTimeout(300);
      await page.screenshot({
        path: join(out, `${info.project.name}-${name}.png`),
        animations: "disabled",
        fullPage: options?.fullPage ?? true,
      });
    },
  });
});
