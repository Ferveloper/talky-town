import { expect, test, type Page } from "./speech-test";
import AxeBuilder from "@axe-core/playwright";
import { bff, createProfile, send, startFree } from "./helpers";

async function expectNoAxeViolations(page: Page) {
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
}

const weekdays = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

type Week = { weekStart: string; previousWeekStart: string; practiceDays: boolean[] } & Record<
  "sessions" | "missionsCompleted",
  number
>;
/** Expectations come from the API's own week, so a run across Madrid midnight stays valid. */
async function weekReport(page: Page, profile: string, weekStart?: string) {
  const query = weekStart ? `?weekStart=${weekStart}` : "";
  const response = await bff(page, `/child-profiles/${profile}/learning-report${query}`);
  expect(response.status).toBe(200);
  return response.data.week as Week;
}

test("the adult understands what the child practised, with the conversation only on demand", async ({
  page,
}) => {
  test.setTimeout(180000);
  const profile = await createProfile(page, "8");
  const alias = (await bff(page, `/child-profiles/${profile}`)).data.alias as string;

  // The child completes a guided mission...
  await page.getByRole("button", { name: "Empezar Animal Adventure" }).click();
  await expect(page).toHaveURL(/\/sessions\/[^/]+$/);
  for (const message of ["A lion!", "I like cats.", "An elephant!"]) await send(page, message);
  await expect(page.getByRole("status").filter({ hasText: "¡Misión completada!" })).toBeVisible();
  const missionSession = page.url().split("/").at(-1)!;

  // ...and then chats freely, making two typical mistakes.
  await page.goto(`/child/${profile}`);
  const freeSession = await startFree(page);
  await send(page, "I likes cats");
  await send(page, "I has a dog");
  await page.getByRole("button", { name: "Terminar conversación", exact: true }).click();
  await expect(page.getByRole("link", { name: "Ver resumen" })).toBeVisible();

  // Adult profile: educational summary, no conversation text.
  const current = await weekReport(page, profile);
  const previous = await weekReport(page, profile, current.previousWeekStart);
  expect(current.sessions + previous.sessions).toBe(2);
  // Turn requests are watched from before the adult navigates anywhere.
  const requestedTurns: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/turns")) requestedTurns.push(request.url());
  });
  await page.goto(`/adult/profiles/${profile}`);
  await expect(page.getByRole("heading", { name: `Progreso de ${alias}`, level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Resumen semanal" })).toBeVisible();
  await expect(page.locator(".loading")).toHaveCount(0);

  const week = page.locator(".weekly-summary");
  for (const [index, name] of weekdays.entries())
    await expect(
      week.getByText(`${name}: ${current.practiceDays[index] ? "practicó" : "sin práctica"}`),
    ).toBeAttached();
  const sessionsStat = week.locator(".week-stats div", { hasText: "Sesiones" });
  await expect(sessionsStat).toContainText(String(current.sessions));
  await expect(week.locator(".week-stats div", { hasText: "Misiones" })).toContainText(
    String(current.missionsCompleted),
  );
  await expect(week.getByRole("button", { name: /Semana siguiente/ })).toBeDisabled();
  await expect(page.getByText(/objetivo semanal/i)).toHaveCount(0);

  await expect(page.locator(".missions-progress")).toContainText("1 de 3");
  const words = page.locator(".practiced-words .word-list");
  for (const word of ["lion", "cat", "elephant", "dog"]) await expect(words).toContainText(word);

  const improvement = page.locator(".improvement-card");
  await expect(improvement.getByRole("heading", { name: "Área de mejora" })).toBeVisible();
  await expect(improvement).toContainText("likes → like");
  // Aggregated fragments only: never the child's full sentences.
  await expect(page.getByText("I likes cats", { exact: true })).toHaveCount(0);

  const badges = page.locator(".latest-badges");
  await expect(badges.getByRole("listitem")).toHaveCount(3);
  await expect(badges).toContainText("Kind Corrector");
  await expectNoAxeViolations(page);

  // The previous week is empty and a calm way back to the current one exists.
  const rangeLabel = week.locator("p[aria-live]");
  const currentRange = await rangeLabel.textContent();
  await week.getByRole("button", { name: /Semana anterior/ }).click();
  await expect(rangeLabel).not.toHaveText(currentRange!);
  await expect(sessionsStat).toContainText(String(previous.sessions));
  await expect(week.getByRole("button", { name: /Semana siguiente/ })).toBeEnabled();
  await expect(improvement).toContainText("likes → like");
  await week.getByRole("button", { name: /Semana siguiente/ }).click();
  await expect(sessionsStat).toContainText(String(current.sessions));

  // Recent activity links to the adult view of each session.
  const activity = page.locator(".recent-activity");
  await expect(activity.getByRole("listitem")).toHaveCount(2);
  await expect(activity.getByRole("listitem").first()).toContainText("Conversación libre");
  await expect(activity.getByRole("listitem").nth(1)).toContainText("Animal Adventure");
  // «Hoy», or «Ayer» if the run crossed Madrid midnight.
  await expect(activity.getByRole("listitem").first()).toContainText(/Hoy|Ayer/);
  await expect(page.getByRole("link", { name: "Seguridad y privacidad" }).first()).toHaveAttribute(
    "href",
    "/safety",
  );

  // Session list.
  await activity.getByRole("link", { name: "Ver todas las sesiones" }).click();
  await expect(page).toHaveURL(new RegExp(`/adult/profiles/${profile}/sessions$`));
  await expect(page.getByRole("heading", { name: `Sesiones de ${alias}`, level: 1 })).toBeVisible();
  const list = page.getByRole("list", { name: "Sesiones" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Cargar más" })).toHaveCount(0);
  await expectNoAxeViolations(page);

  // A mission session: summary only, conversation collapsed.
  await list.getByRole("link", { name: /Animal Adventure/ }).click();
  await expect(page).toHaveURL(new RegExp(`/sessions/${missionSession}$`));
  await expect(page.getByRole("heading", { name: `Sesión de ${alias}` })).toBeVisible();
  await expect(page.getByText("Misión completada.")).toBeVisible();
  await page.goBack();

  // The free conversation: hidden first, then unfolded on demand.
  await list.getByRole("link", { name: /Conversación libre/ }).click();
  await expect(page).toHaveURL(new RegExp(`/sessions/${freeSession}$`));
  await expect(page.getByRole("heading", { name: `Sesión de ${alias}` })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Práctica libre" })).toBeVisible();
  const toggle = page.getByRole("button", { name: "Ver conversación" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("I likes cats", { exact: true })).toBeHidden();
  await expectNoAxeViolations(page);
  // Nothing about turns was requested while the conversation stayed folded.
  expect(requestedTurns).toEqual([]);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(/conversación del niño/)).toBeVisible();
  await expect(page.getByText("I likes cats", { exact: true })).toBeVisible();
  await expect(page.getByText("I has a dog", { exact: true })).toBeVisible();
  expect(requestedTurns.length).toBeGreaterThan(0);
  await expectNoAxeViolations(page);
  await page.screenshot({
    path: `test-results/adult-session-${test.info().project.name}.png`,
    fullPage: true,
  });
});
