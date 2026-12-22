import { afterEach, describe, expect, it, vi } from "vitest";

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  cookies: () => ({ get: () => undefined }),
  headers: () => incoming.headers,
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
import { demoAuthMode } from "../lib/server/auth";
import Page, { dynamic } from "../app/(public)/login/page";

afterEach(() => {
  vi.unstubAllGlobals();
});
const answer = (value: Response | Error) =>
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => {
      if (value instanceof Error) throw value;
      return value;
    }),
  );

describe("demo login mode, read on the server", () => {
  it("asks the API and never caches the answer", async () => {
    answer(Response.json({ mode: "open" }));
    await expect(demoAuthMode()).resolves.toBe("open");
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toMatch(/\/auth\/demo\/mode$/);
    expect(vi.mocked(fetch).mock.calls[0]?.[1]).toMatchObject({ cache: "no-store" });
    answer(Response.json({ mode: "password" }));
    await expect(demoAuthMode()).resolves.toBe("password");
  });

  it("falls back to the credential form for anything unexpected", async () => {
    answer(Response.json({ mode: "something" }));
    await expect(demoAuthMode()).resolves.toBe("password");
    answer(Response.json({ mode: "open" }, { status: 500 }));
    await expect(demoAuthMode()).resolves.toBe("password");
    answer(new Response("not json"));
    await expect(demoAuthMode()).resolves.toBe("password");
    answer(new Error("connect ECONNREFUSED"));
    await expect(demoAuthMode()).resolves.toBe("password");
  });

  it("renders the login page with the server's mode and is never prerendered", async () => {
    expect(dynamic).toBe("force-dynamic");
    answer(Response.json({ mode: "password" }));
    const element = await Page();
    expect(element.props.mode).toBe("password");
  });
});
