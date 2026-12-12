import { expect, test } from "./speech-test";
import { expectNoAxeViolations, login, send } from "./helpers";

const xpOf = (text: string | null) => Number(/(\d+) XP/.exec(text ?? "")?.[1] ?? Number.NaN);

/**
 * Roadmap path, literally: demo login → /profiles → an EXISTING profile (the "Sofia" fixture seeded by
 * test/helpers/browser-fixtures.ts, never a new one) → start a mission → send a message → XP is visible
 * in the conversation and in progress. XP is compared against the value the profile had before this
 * run, so the test depends neither on the clock nor on what other specs did.
 * NOTE: this spec mutates the seeded Sofia profile (XP, sessions, missions), so no other spec may
 * depend on Sofia's seeded figures.
 */
test("demo login → existing profile → mission → message → XP in conversation and progress", async ({
  page,
}) => {
  await login(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "¿Quién va a practicar?" }),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  // The card's accessible name includes avatar and stats, so match its heading exactly instead.
  const sofia = page
    .getByRole("link")
    .filter({ has: page.getByRole("heading", { name: "Sofia", exact: true }) });
  await expect(sofia).toHaveCount(1);
  const before = xpOf(await sofia.textContent());
  expect(before).toBeGreaterThanOrEqual(0);
  await sofia.click();
  await expect(page).toHaveURL(/\/child\/[^/]+$/);
  const profile = page.url().split("/").at(-1)!;
  await expect(page.getByRole("heading", { level: 1, name: "¡Hola, Sofia!" })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole("link", { name: "Ir a una misión →" }).click();
  await expect(page).toHaveURL(new RegExp(`/child/${profile}/missions$`));
  await page.getByRole("button", { name: "Empezar Animal Adventure" }).click();
  await expect(page).toHaveURL(/\/sessions\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mi misión" })).toBeVisible();
  await expect(page.locator(".conversation-heading span")).toHaveText("0 XP");
  await expect(page.getByLabel("Tu mensaje en inglés")).toBeEnabled();

  await send(page, "A lion!");
  await expect(page.locator(".bubble.avatar").last()).toBeVisible();
  const celebration = page.locator(".celebration").filter({ hasText: "¡Buen trabajo!" });
  await expect(celebration).toBeVisible();
  const earned = xpOf(await celebration.textContent());
  expect(earned).toBeGreaterThan(0);
  await expect(page.locator(".conversation-heading span")).toHaveText(`${earned} XP`);
  await expectNoAxeViolations(page);

  await page.getByRole("link", { name: "← Mi rincón" }).click();
  await page.getByRole("link", { name: "Mis recompensas" }).click();
  await expect(page).toHaveURL(new RegExp(`/child/${profile}/rewards$`));
  await expect(page.locator(".xp-block")).toContainText(`${before + earned} XP`);
  await expectNoAxeViolations(page);
});
