import { expect, test, type Page } from "@playwright/test";
import { installSpeech } from "./speech-fakes";

/**
 * Public verification of the deployed demo (ADR 0024). Runs only through
 * `pnpm e2e:demo`: it needs DEMO_BASE_URL and never starts a local stack.
 * Tests that log in also need DEMO_EMAIL and DEMO_PASSWORD, which are read from the
 * environment and never written anywhere. The journey creates one "Prueba E2E" profile
 * in the shared demo; deploy/demo/reset-demo.sh removes it.
 */
const baseURL = process.env.DEMO_BASE_URL;
const email = process.env.DEMO_EMAIL;
const password = process.env.DEMO_PASSWORD;
const credentialed = Boolean(email && password);

test.skip(!baseURL, "Set DEMO_BASE_URL to the deployed demo origin to run the public checks.");
test.use({ baseURL });
test.describe.configure({ mode: "serial" });

const probe = (page: Page, path: string, init?: { method?: string; body?: unknown }) =>
  page.evaluate(
    async ({ path, init }) => {
      const response = await fetch(path, {
        method: init?.method ?? "GET",
        redirect: "manual",
        headers: { "Content-Type": "application/json", "X-TalkyTown-Request": "1" },
        ...(init?.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      });
      const text = await response.text();
      let code: string | undefined;
      try {
        code = (JSON.parse(text) as { code?: string }).code;
      } catch {
        /* not JSON */
      }
      return { status: response.status, code };
    },
    { path, init },
  );

async function submitLogin(page: Page, who: string, secret: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(who);
  await page.getByLabel("Contraseña").fill(secret);
  const done = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/auth/demo") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Entrar en la demo" }).click();
  return (await done).status();
}

test("protected routes redirect to the login without credentials", async ({ page }) => {
  for (const path of ["/profiles", "/adult", "/child/anything"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await page.goto("/login");
  // The demo is private: the form asks for credentials instead of a one-click entry.
  await expect(page.getByLabel("Correo")).toBeVisible();
  await expect(page.getByLabel("Contraseña")).toBeVisible();
  await page.goto("/login");
  expect(await probe(page, "/api/child-profiles")).toMatchObject({ status: 401 });
});

test("a wrong password is rejected with the friendly error", async ({ page }) => {
  const status = await submitLogin(page, "nadie@example.invalid", "not-the-demo-password-123");
  expect(status).toBe(401);
  await expect(page.getByText("El correo o la contraseña no coinciden.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Contraseña")).toHaveValue("");
});

test("api docs and direct api paths are not reachable", async ({ page }) => {
  await page.goto("/login");
  for (const path of [
    "/docs",
    "/docs-json",
    "/api/docs",
    "/health",
    "/health/ready",
    "/api/health",
    "/api/health/ready",
    "/auth/demo",
    "/child-profiles",
  ]) {
    const { status } = await probe(page, path);
    expect(status, path).toBeGreaterThanOrEqual(400);
    expect(status, path).not.toBe(500);
  }
  for (const path of ["/docs", "/health/ready"]) {
    expect((await probe(page, path)).status, path).toBe(404);
  }
});

test("responses carry the security headers", async ({ page }) => {
  for (const path of ["/login", "/safety"]) {
    const response = await page.goto(path);
    const headers = response!.headers();
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"], path).toBe(
      "microphone=(self), camera=(), geolocation=()",
    );
  }
});

test.describe("with demo credentials", () => {
  test.skip(!credentialed, "Set DEMO_EMAIL and DEMO_PASSWORD to run the credentialed journey.");
  test.setTimeout(240_000);

  test("login → child profile → mission → message → XP → server voice", async ({ page }) => {
    // Headless Chromium has no speech engine: fake only the browser APIs. The server audio is real.
    await installSpeech(page);
    let status = await submitLogin(page, email!, password!);
    if (status === 429) {
      // A recent burst or run locked the login bucket for about a minute.
      await page.waitForTimeout(65_000);
      status = await submitLogin(page, email!, password!);
    }
    expect(status).toBe(200);
    await expect(page).toHaveURL(/\/profiles$/);

    await page.getByRole("link", { name: /Nuevo perfil/ }).click();
    await page.getByLabel("Alias ficticio").fill(`Prueba E2E ${Date.now().toString(36)}`);
    await page.getByRole("combobox", { name: "Edad", exact: true }).selectOption("8");
    await page.getByRole("button", { name: "Crear perfil", exact: true }).click();
    await expect(page).toHaveURL(/\/child\/[^/]+$/);

    await page.getByRole("button", { name: "Empezar Animal Adventure" }).click();
    await expect(page).toHaveURL(/\/sessions\/[^/]+$/);
    for (const text of ["dog", "I likes dogs", "cat"]) {
      await expect(page.getByLabel("Tu mensaje en inglés")).toBeEnabled();
      await page.getByLabel("Tu mensaje en inglés").fill(text);
      await page.getByRole("button", { name: "Enviar mensaje" }).click();
      await expect(
        page.locator(".bubble.child").filter({ has: page.getByText(text, { exact: true }) }),
      ).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "Ver resumen" })).toBeVisible();
    await expect(page.locator(".conversation-heading")).toContainText("45 XP");

    const reply = page.locator(".bubble.avatar").last();
    await expect(reply.getByText("Voz: Kokoro (servidor local)")).toBeVisible();
    const audio = page.waitForResponse(/\/turns\/[^/]+\/speech$/);
    await reply.getByRole("button", { name: "Escuchar respuesta" }).click();
    const response = await audio;
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^audio\//);
    expect((await response.body()).byteLength).toBeGreaterThan(1000);
  });
});

test("a login burst is rate limited per client and the other routes stay available", async ({
  page,
}) => {
  await page.goto("/login");
  const statuses: number[] = [];
  let limited: { status: number; code?: string } | undefined;
  for (let attempt = 0; attempt < 12 && !limited; attempt += 1) {
    const result = await probe(page, "/api/auth/demo", {
      method: "POST",
      body: { email: "rafaga@example.invalid", password: "not-the-demo-password-123" },
    });
    statuses.push(result.status);
    if (result.status === 429) limited = result;
  }
  // Every refused attempt is a 401 until the bucket is exhausted; then 429.
  expect(
    statuses.slice(0, -1).every((status) => status === 401),
    statuses.join(),
  ).toBe(true);
  expect(limited, statuses.join()).toBeDefined();
  expect(limited!.code).toBe("RATE_LIMITED");
  // Only the login bucket is locked: public pages and the session check still answer.
  expect((await page.goto("/login"))!.status()).toBe(200);
  expect(await probe(page, "/api/child-profiles")).toMatchObject({ status: 401 });
});
