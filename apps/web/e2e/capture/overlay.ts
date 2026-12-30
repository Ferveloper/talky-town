import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { captions, closingCard, type CaptionKey } from "./captions";

/** `speaker` is who talks: the narrator, or the avatar with the voice of the app. */
export type Cue = {
  key: string;
  speaker: "narrator" | "avatar";
  text: string;
  start: number;
  /** Length of the voice, or of a comfortable reading when there is no narration. */
  length: number;
  end: number;
};

/** Height kept free for one line of subtitles, in CSS pixels. convert.mjs draws them there. */
const BAND = 64;
const CHARS_PER_SECOND = 15;
const MINIMUM_MS = 2000;
/** Silence between two sentences of the narrator. */
const GAP_MS = 350;
/** How long a subtitle stays after its voice ends, unless the next one starts before. */
const LINGER_MS = 700;

/** Runs in the page: keeps the band free and draws the closing card. */
function install(options: { band: number; card: typeof closingCard }) {
  const showCard = () => {
    const card = document.createElement("div");
    card.id = "tt-card";
    card.setAttribute("aria-hidden", "true");
    card.style.cssText =
      "position:fixed;inset:0;z-index:2147483647;background:#241a52;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:34px;font-weight:600";
    card.style.fontFamily = getComputedStyle(document.body).fontFamily;
    const line = (text: string, style: string) => {
      const element = document.createElement("div");
      element.style.cssText = style;
      element.textContent = text;
      card.append(element);
    };
    line(options.card.title, "font-size:96px;font-weight:800;margin-bottom:16px");
    line(options.card.subtitle, "margin-bottom:48px");
    for (const credit of options.card.credits) {
      line(credit, "font-size:19px;font-weight:400;line-height:1.7;color:#d9d3f5");
    }
    document.documentElement.append(card);
  };
  Object.assign(window, { ttCard: showCard });
  document.addEventListener("DOMContentLoaded", () => {
    // Lets the last elements of a page scroll above the band.
    const style = document.createElement("style");
    style.textContent = `body{padding-bottom:${options.band}px !important}`;
    document.head.append(style);
  });
}

/** Length of a PCM WAV file in milliseconds. */
function wavLength(path: string) {
  const file = readFileSync(path);
  const byteRate = file.readUInt32LE(28);
  let offset = 12;
  while (offset + 8 <= file.length) {
    const size = file.readUInt32LE(offset + 4);
    if (file.toString("ascii", offset, offset + 4) === "data") return (size / byteRate) * 1000;
    offset += 8 + size + (size % 2);
  }
  throw new Error(`${path} has no audio data`);
}

/**
 * Paces the demo video with its narration. The recording stays clean: the subtitles, the voices and
 * the music are added later by convert.mjs from the times written here.
 */
export async function createNarration(page: Page, folder?: string) {
  await page.addInitScript(install, { band: BAND, card: closingCard });
  // Call right after creating the page: that is where the video starts.
  const origin = Date.now();
  const cues: Cue[] = [];
  let freeAt = 0;

  const now = () => Date.now() - origin;
  /** Waits until the current sentence has been heard. */
  const settle = () => page.waitForTimeout(Math.max(0, freeAt - now()));

  /** Scrolls the element into view and checks that the subtitle band does not cover it. */
  async function reveal(target: Locator) {
    await expect(target).toBeVisible();
    await target.evaluate((element, band) => {
      element.scrollIntoView({ block: "nearest" });
      const box = element.getBoundingClientRect();
      const offset = box.top + box.height / 2 - (window.innerHeight - band) / 2;
      window.scrollBy({ top: offset, behavior: "smooth" });
    }, BAND);
    await page.waitForTimeout(700);
    const box = (await target.boundingBox())!;
    expect(box.y, "the element starts above the viewport").toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, "the subtitles cover the element").toBeLessThanOrEqual(
      page.viewportSize()!.height - BAND,
    );
  }

  function push(key: string, speaker: Cue["speaker"], text: string, length: number) {
    const start = now();
    const previous = cues.at(-1);
    if (previous) previous.end = Math.min(previous.end, start);
    cues.push({ key, speaker, text, start, length, end: start + length + LINGER_MS });
    freeAt = start + length + GAP_MS;
  }

  /** Waits for the previous sentence, then starts the next one and shows what it talks about. */
  async function say(key: CaptionKey, target?: Locator) {
    await settle();
    const { text } = captions[key];
    const file = folder && join(folder, `${key}.wav`);
    if (file && !existsSync(file)) throw new Error(`${file} not found: run narrate.py first.`);
    const reading = Math.max(MINIMUM_MS, (text.length / CHARS_PER_SECOND) * 1000);
    push(key, "narrator", text, file ? wavLength(file) : reading);
    if (key === "closing") {
      await page.evaluate(() => (window as unknown as { ttCard: () => void }).ttCard());
    }
    if (target) await reveal(target);
  }

  /** Records that the avatar is speaking now; `file` is the audio that the app is playing. */
  const avatarSpeaks = (text: string, file: string) =>
    push("avatar", "avatar", text, wavLength(file));

  /** Writes the `.srt` and the times that convert.mjs needs. */
  function finish(base: string, gif: [CaptionKey, CaptionKey]) {
    const find = (key: string) => cues.find((cue) => cue.key === key)!;
    const stamp = (ms: number) => new Date(ms).toISOString().slice(11, 23).replace(".", ",");
    writeFileSync(
      `${base}.srt`,
      cues
        .map(({ start, end, text }, i) => `${i + 1}\n${stamp(start)} --> ${stamp(end)}\n${text}\n`)
        .join("\n"),
    );
    const excerpt = { start: find(gif[0]).start, end: find(gif[1]).end };
    writeFileSync(
      `${base}.json`,
      JSON.stringify({ narration: folder ?? null, end: now(), gif: excerpt, cues }, null, 2),
    );
  }

  return { say, reveal, settle, avatarSpeaks, finish };
}
