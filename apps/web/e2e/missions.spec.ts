import { expect, test, type Page } from "./speech-test";
import AxeBuilder from "@axe-core/playwright";
import { bff, createProfile, send } from "./helpers";

type Mission = {
  title: string;
  /** Spanish objective labels and English hints, as shown to the child. */
  objectives: [string, string][];
  opening: string;
  messages: [string, string, string];
  reactions: [string, string, string];
  bonusXp: number;
  words: string[];
  tip: string;
};

const meet: Mission = {
  title: "Meet a New Friend",
  objectives: [
    ["Saluda", "Hello!"],
    ["Di tu nombre", "I'm Sam."],
    ["Di qué te gusta", "I like dogs."],
  ],
  opening: "Hi! I'm Luna and I'm new in the park.",
  messages: ["Hello", "My name is Leo", "I like cats"],
  reactions: ["Hello! I'm happy to see you.", "Nice to meet you!", "Cool! Now we are friends."],
  bonusXp: 25,
  words: ["hello", "name", "cat"],
  tip: "Para presentarte di «I'm» y tu nombre de pila.",
};
const animal: Mission = {
  title: "Animal Adventure",
  objectives: [
    ["Nombra un animal", "A lion!"],
    ["Di qué animal te gusta", "I like cats."],
    ["Nombra otro animal", "An elephant!"],
  ],
  opening: "Welcome to the zoo! I'm Luna, your zoo guide.",
  messages: ["A lion!", "I like cats.", "An elephant!"],
  reactions: ["Great animal!", "Nice choice!", "Wow, two different animals!"],
  bonusXp: 30,
  words: ["lion", "cat", "elephant"],
  tip: "Para decir lo que te gusta usa «I like» y el animal",
};
const iceCream: Mission = {
  title: "Ice Cream Shop",
  objectives: [
    ["Pide un helado", "Can I have an ice cream, please?"],
    ["Elige un sabor", "Chocolate, please."],
    ["Da las gracias", "Thank you!"],
  ],
  opening: "Welcome to my ice cream shop! I'm Luna.",
  messages: ["Can I have an ice cream, please?", "Chocolate, please.", "Thank you!"],
  reactions: ["One ice cream coming up!", "Yummy choice!", "You're welcome! Enjoy your treat."],
  bonusXp: 40,
  words: ["ice cream", "please", "chocolate", "thank you"],
  tip: "Pide con educación: «Can I have…, please?»",
};
const space: Mission = {
  title: "Space Explorer",
  objectives: [
    ["¿Qué brilla de noche?", "The stars!"],
    ["¿De qué color es Marte?", "Mars is red."],
    ["¿Cómo viajan los astronautas?", "In a rocket!"],
  ],
  opening: "Blast off! I'm Luna, your space guide.",
  messages: ["The stars!", "Mars is red.", "In a rocket!"],
  reactions: [
    "Yes! Stars and the moon shine at night.",
    "Right! Mars is the red planet.",
    "Exactly! Astronauts fly in rockets.",
  ],
  bonusXp: 50,
  words: ["star", "mars", "red", "rocket"],
  tip: "«Star» es estrella, «moon» es luna y «rocket» es cohete.",
};
const practiceXp = 15;

const progressBar = (page: Page) =>
  page.getByRole("progressbar", { name: "Progreso de la misión" });
const sessionId = (page: Page) => page.url().split("/").at(-1)!;

async function expectNoAxeViolations(page: Page) {
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);
}

/** Header at `met` objectives: title, progress, current objective + hint and the checklist. */
async function expectHeader(page: Page, mission: Mission, met: 0 | 1 | 2 | 3) {
  const progress = [0, 33, 67, 100][met]!;
  await expect(page.getByRole("heading", { name: mission.title, level: 2 })).toBeVisible();
  await expect(progressBar(page)).toHaveAttribute("value", String(progress));
  await expect(page.locator(".mission-percent")).toHaveText(`${progress}%`);
  const checklist = page.getByRole("list", { name: "Objetivos de la misión" });
  await expect(checklist.getByRole("listitem")).toHaveCount(3);
  await expect(checklist.locator("li.done")).toHaveCount(met);
  for (const [index, [label]] of mission.objectives.entries())
    await expect(checklist.getByRole("listitem").nth(index)).toContainText(label);
  if (met < 3) {
    const [label, hint] = mission.objectives[met]!;
    await expect(page.getByTestId("mission-current")).toContainText(label);
    await expect(page.getByTestId("mission-current")).toContainText(hint);
    await expect(checklist.locator("li.current")).toContainText(label);
  } else {
    await expect(page.getByTestId("mission-current")).toHaveCount(0);
    await expect(page.getByText("¡Has cumplido todos los objetivos!")).toBeVisible();
  }
}

/** Plays the three scripted messages, checking header, checklist and avatar reaction each time. */
async function playMission(page: Page, mission: Mission) {
  await expect(page).toHaveURL(/\/sessions\/[^/]+$/);
  await expect(page.getByLabel("Tu mensaje en inglés")).toBeEnabled();
  await expect(page.locator(".bubble.avatar").first()).toContainText(mission.opening);
  await expectHeader(page, mission, 0);
  await expect(page.getByText(/Misión completada/)).toHaveCount(0);
  for (const [index, message] of mission.messages.entries()) {
    await send(page, message);
    await expect(page.locator(".bubble.avatar").last()).toContainText(mission.reactions[index]!);
    await expectHeader(page, mission, (index + 1) as 1 | 2 | 3);
  }
  await expect(page.getByRole("status").filter({ hasText: "¡Misión completada!" })).toHaveText(
    new RegExp(`¡Misión completada! \\+${mission.bonusXp} XP`),
  );
  await expect(page.getByRole("link", { name: "Ver resumen" })).toBeVisible();
  await expect(page.locator(".conversation-heading")).toContainText(
    `${practiceXp + mission.bonusXp} XP`,
  );
}

/** Persisted summary, checked straight after the mission and again after a reload. */
async function expectSummary(
  page: Page,
  mission: Mission,
  expected: { alias: string; badges: string[]; totalXp: number },
) {
  const check = async () => {
    await expect(
      page.getByRole("heading", { name: `¡Buen trabajo, ${expected.alias}!`, level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: mission.title, level: 2 })).toBeVisible();
    await expect(page.locator(".big-xp")).toHaveText(`${practiceXp + mission.bonusXp} XP`);
    const breakdown = page.locator(".xp-breakdown");
    await expect(breakdown.locator("div", { hasText: "Práctica" })).toContainText(
      `+${practiceXp} XP`,
    );
    await expect(breakdown.locator("div", { hasText: "Extra de misión" })).toContainText(
      `+${mission.bonusXp} XP`,
    );
    await expect(page.locator(".total-xp")).toContainText(`${expected.totalXp} XP`);
    const objectives = page.locator(".objective-list li");
    await expect(objectives).toHaveCount(3);
    await expect(page.locator(".objective-list li.done")).toHaveCount(3);
    for (const [index, [label, hint]] of mission.objectives.entries()) {
      await expect(objectives.nth(index)).toContainText(label);
      await expect(objectives.nth(index)).toContainText(hint);
    }
    await expect(page.getByText("¡Misión completada!", { exact: true })).toBeVisible();
    const badges = page.getByRole("region", { name: "Insignias nuevas" });
    if (expected.badges.length) {
      await expect(badges.getByRole("heading", { level: 2 })).toHaveCount(expected.badges.length);
      expect((await badges.getByRole("heading", { level: 2 }).allTextContents()).sort()).toEqual(
        [...expected.badges].sort(),
      );
      await expect(badges.getByText("¡Nueva insignia desbloqueada!")).toHaveCount(
        expected.badges.length,
      );
    } else await expect(badges).toHaveCount(0);
    await expect(page.locator(".word-list > span")).toHaveText(mission.words);
    await expect(page.locator(".mission-tip")).toContainText(`Recuerda: ${mission.tip}`);
    await expect(page.getByRole("link", { name: "Otra misión" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Volver al inicio" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver mi progreso" })).toBeVisible();
  };
  await check();
  await page.reload();
  await expect(page.locator(".loading")).toHaveCount(0);
  await check();
}

async function profileAlias(page: Page, profile: string) {
  return (await bff(page, `/child-profiles/${profile}`)).data.alias as string;
}

test("age 6: Meet a New Friend from the home to a persisted summary", async ({ page }) => {
  test.setTimeout(120000);
  const profile = await createProfile(page, "6");
  const alias = await profileAlias(page, profile);

  // Home recommends the first mission for this age and shows no full catalogue.
  await expect(page.getByRole("heading", { name: "Tu próxima misión" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Empezar / })).toHaveCount(1);
  const card = page.locator(".mission-card");
  await expect(card).toContainText("5–7 años");
  await expect(card.getByRole("img", { name: "Dificultad: 1 de 3" })).toBeVisible();
  await expect(card).toContainText("+25 XP");
  await page.getByRole("button", { name: "Empezar Meet a New Friend" }).click();

  await playMission(page, meet);
  await expectNoAxeViolations(page);
  const session = sessionId(page);
  // The mission celebration is not repeated after a reload.
  await page.reload();
  await expect(page.getByRole("link", { name: "Ver resumen" })).toBeVisible();
  await expect(page.getByText(/Misión completada/)).toHaveCount(0);
  await expectHeader(page, meet, 3);

  const stored = (await bff(page, `/conversations/sessions/${session}/summary`)).data;
  expect(stored.completionRewardXp).toBe(meet.bonusXp);
  expect(stored.practicedWords).toEqual(meet.words);
  await page.getByRole("link", { name: "Ver resumen" }).click();
  await expect(page).toHaveURL(/\/summary$/);
  await expectSummary(page, meet, {
    alias,
    badges: ["First Talk", "Mission Complete"],
    totalXp: 40,
  });
  await expectNoAxeViolations(page);

  // Back home: the next mission for this age is recommended; the list marks the finished one.
  await page.getByRole("link", { name: "Volver al inicio" }).click();
  await expect(page.getByRole("button", { name: /^Empezar / })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Empezar Animal Adventure" })).toBeVisible();
  await page.getByRole("link", { name: /Ir a una misión/ }).click();
  await expect(page.getByRole("heading", { name: "Elige tu misión" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Empezar / })).toHaveCount(2);
  await expect(page.locator(".mission-card", { hasText: "Meet a New Friend" })).toContainText(
    "Completada",
  );
});

test("age 8: three missions in a row unlock Mission Hero", async ({ page }) => {
  test.setTimeout(240000);
  const profile = await createProfile(page, "8");
  const alias = await profileAlias(page, profile);

  // Animal Adventure is the first mission for age 8 and is recommended on the home.
  await page.getByRole("button", { name: "Empezar Animal Adventure" }).click();
  await playMission(page, animal);
  let session = sessionId(page);
  expect((await bff(page, `/conversations/sessions/${session}/summary`)).data).toMatchObject({
    completionRewardXp: animal.bonusXp,
    practicedWords: animal.words,
  });
  await page.getByRole("link", { name: "Ver resumen" }).click();
  await expectSummary(page, animal, {
    alias,
    badges: ["First Talk", "Animal Explorer", "Mission Complete"],
    totalXp: 45,
  });

  // «Otra misión» lists all three missions for this age with the finished one marked.
  await page.getByRole("link", { name: "Otra misión" }).click();
  await expect(page.getByRole("heading", { name: "Elige tu misión" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Empezar / })).toHaveCount(3);
  await expect(page.locator(".mission-card", { hasText: "Animal Adventure" })).toContainText(
    "Completada",
  );
  await expect(page.locator(".mission-card", { hasText: "Ice Cream Shop" })).toContainText(
    "8–12 años",
  );
  await expect(
    page
      .locator(".mission-card", { hasText: "Space Explorer" })
      .getByRole("img", { name: "Dificultad: 3 de 3" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Empezar Ice Cream Shop" }).click();

  await playMission(page, iceCream);
  session = sessionId(page);
  expect((await bff(page, `/conversations/sessions/${session}/summary`)).data).toMatchObject({
    completionRewardXp: iceCream.bonusXp,
  });
  await page.getByRole("link", { name: "Ver resumen" }).click();
  await expectSummary(page, iceCream, { alias, badges: [], totalXp: 100 });

  // The home now recommends the remaining mission.
  await page.getByRole("link", { name: "Volver al inicio" }).click();
  await expect(page.getByRole("button", { name: /^Empezar / })).toHaveCount(1);
  await page.getByRole("button", { name: "Empezar Space Explorer" }).click();

  await playMission(page, space);
  session = sessionId(page);
  expect((await bff(page, `/conversations/sessions/${session}/summary`)).data).toMatchObject({
    completionRewardXp: space.bonusXp,
  });
  await page.getByRole("link", { name: "Ver resumen" }).click();
  await expectSummary(page, space, { alias, badges: ["Mission Hero"], totalXp: 165 });
  await expectNoAxeViolations(page);

  const progress = (await bff(page, `/child-profiles/${profile}/progress`)).data;
  expect(progress).toMatchObject({ xpTotal: 165, completedMissionCount: 3, completedSessions: 3 });
  expect(progress.completedMissionCodes.sort()).toEqual([
    "animal-adventure",
    "ice-cream-shop",
    "space-explorer",
  ]);
  expect(progress.badges.map((badge: { code: string }) => badge.code)).toEqual(
    expect.arrayContaining(["mission-hero", "mission-complete", "animal-explorer", "first-talk"]),
  );

  await page.getByRole("link", { name: "Ver mi progreso" }).click();
  await expect(page.locator(".badge-card", { hasText: "Mission Hero" })).not.toHaveClass(/locked/);

  // Every mission is complete now: the home congratulates instead of recommending.
  await page.goto(`/child/${profile}`);
  await expect(page.getByText(/completado todas tus misiones/)).toBeVisible();
});

test("free talk summary keeps no objectives, tip or mission bonus", async ({ page }) => {
  await createProfile(page, "8");
  await page.getByRole("button", { name: "Conversación libre", exact: true }).click();
  await expect(page).toHaveURL(/\/sessions\/[^/]+$/);
  await expect(page.locator(".mission-header")).toHaveCount(0);
  await send(page, "dog");
  await page.getByRole("button", { name: "Terminar conversación", exact: true }).click();
  await page.getByRole("link", { name: "Ver resumen" }).click();
  await expect(page.getByRole("heading", { name: "Conversación libre", level: 2 })).toBeVisible();
  await expect(page.locator(".objective-list")).toHaveCount(0);
  await expect(page.locator(".mission-tip")).toHaveCount(0);
  await expect(page.getByText("Extra de misión")).toHaveCount(0);
  await expect(page.locator(".word-list > span")).toHaveText(["dog"]);
  await expect(page.getByRole("link", { name: "Otra misión" })).toBeVisible();
  await page.reload();
  await expect(page.locator(".word-list > span")).toHaveText(["dog"]);
});
