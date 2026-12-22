import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Page } from "@playwright/test";

/**
 * Headless Chromium on a server often has no colour emoji font, so mission icons and the
 * correction marker render as empty boxes. When CAPTURE_EMOJI_DIR points at the unpacked
 * `@fontsource/noto-emoji` package (the monochrome outline font; the colour one does not paint in headless Chromium), serve its fonts to the page as extra faces of the
 * app's own font (they only cover emoji code points). Capture only: nothing ships with the app.
 */
export async function installEmojiFont(page: Page) {
  const dir = process.env.CAPTURE_EMOJI_DIR;
  if (!dir) return;
  // Drop the keycap subset: it also covers the ASCII digits and would blank them.
  const base = readFileSync(join(dir, "index.css"), "utf8")
    .split(/\n(?=\/\* noto-)/)
    .filter(
      (face) => !face.includes("U+23,U+2a,U+30-39") && !/unicode-range:[^;]*U\+30-39/.test(face),
    )
    .join("\n")
    .replace(/'Noto (Color )?Emoji'/g, "'Quicksand'")
    .replaceAll("url(./files/", "url(/__emoji/");
  // A face only joins the app's family when its weight descriptor equals the requested weight.
  const css = [300, 400, 500, 600, 700]
    .map((weight) => base.replaceAll("font-weight: 400;", `font-weight: ${weight};`))
    .join("\n");
  await page.route("**/__emoji/**", (route) =>
    route.fulfill({ path: join(dir, "files", basename(new URL(route.request().url()).pathname)) }),
  );
  await page.addInitScript((content) => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = content;
      document.head.append(style);
    });
  }, css);
}
