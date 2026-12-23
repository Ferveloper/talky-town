import { afterEach, describe, expect, it, vi } from "vitest";

const incoming = vi.hoisted(() => ({
  headers: new Headers(),
  token: "adult-token" as string | undefined,
}));
vi.mock("next/headers", () => ({
  cookies: () => ({ get: () => (incoming.token ? { value: incoming.token } : undefined) }),
  headers: () => incoming.headers,
}));
// Like the real one: it interrupts the render by throwing an error with a digest.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${path}` });
  }),
}));
import { UNKNOWN_CLIENT } from "../lib/server/bff";
import { demoAuthMode, requireAdult } from "../lib/server/auth";

afterEach(() => {
  vi.unstubAllGlobals();
  incoming.headers = new Headers();
  incoming.token = "adult-token";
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

describe("the identity check of the private layout", () => {
  const toLogin = { digest: "NEXT_REDIRECT;/login" };
  it("sends visitors without a session to the login page before asking the API", async () => {
    backend();
    incoming.token = undefined;
    await expect(requireAdult()).rejects.toMatchObject(toLogin);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends an expired session to the login page", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    await expect(requireAdult()).rejects.toMatchObject(toLogin);
  });

  it("does not log anyone out when the API fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    await expect(requireAdult()).rejects.toThrow("BACKEND_UNAVAILABLE");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED api:3001")));
    await expect(requireAdult()).rejects.toThrow(/^El servidor no está disponible/);
  });
});
