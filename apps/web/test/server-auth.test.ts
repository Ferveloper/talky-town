import { afterEach, describe, expect, it, vi } from "vitest";

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  cookies: () => ({ get: () => ({ value: "adult-token" }) }),
  headers: () => incoming.headers,
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
import { UNKNOWN_CLIENT } from "../lib/server/bff";
import { demoAuthMode, requireAdult } from "../lib/server/auth";

afterEach(() => {
  vi.unstubAllGlobals();
  incoming.headers = new Headers();
});
function backend() {
  const fetchMock = vi
    .fn()
    .mockImplementation(async (url: string) =>
      Response.json(url.endsWith("/auth/me") ? { id: "adult" } : { mode: "password" }),
    );
  vi.stubGlobal("fetch", fetchMock);
  return () =>
    fetchMock.mock.calls.map(([url, init]) => ({
      path: new URL(url as string).pathname,
      forwarded: (init?.headers as Record<string, string>)["X-Forwarded-For"],
    }));
}

describe("server-side calls count the visitor, not the web container", () => {
  it("forwards the address the proxy appended to the layout identity check and the login mode", async () => {
    incoming.headers = new Headers({ "x-forwarded-for": "garbage, 203.0.113.7" });
    const calls = backend();
    await requireAdult();
    await demoAuthMode();
    expect(calls()).toEqual([
      { path: "/auth/me", forwarded: "203.0.113.7" },
      { path: "/auth/demo/mode", forwarded: "203.0.113.7" },
    ]);
  });

  it("uses the separate bucket for unknown clients when the header is missing or unusable", async () => {
    const calls = backend();
    await requireAdult();
    incoming.headers = new Headers({ "x-forwarded-for": "not an address" });
    await demoAuthMode();
    expect(calls().map((call) => call.forwarded)).toEqual([UNKNOWN_CLIENT, UNKNOWN_CLIENT]);
  });

  it("still sends the adult token and no cache", async () => {
    backend();
    await requireAdult();
    expect(vi.mocked(fetch).mock.calls[0]?.[1]).toMatchObject({
      cache: "no-store",
      headers: { Authorization: "Bearer adult-token" },
    });
  });
});
