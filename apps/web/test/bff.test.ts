import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const none = { params: Promise.resolve({}) };
const state = vi.hoisted(() => ({ token: "test-token" as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: () => ({ get: () => (state.token ? { value: state.token } : undefined) }),
  headers: () => new Headers(),
}));
import { UNKNOWN_CLIENT } from "../lib/server/bff";
import { POST as login } from "../app/api/auth/demo/route";
import { POST as logout } from "../app/api/auth/logout/route";
import { POST as end } from "../app/api/conversations/sessions/[sessionId]/end/route";
import { POST as testProvider } from "../app/api/ai-providers/[providerType]/test/route";
import { POST as message } from "../app/api/conversations/sessions/[sessionId]/messages/route";
import { GET as profiles } from "../app/api/child-profiles/route";
import { GET as summary } from "../app/api/conversations/sessions/[sessionId]/summary/route";
import { GET as turns } from "../app/api/conversations/sessions/[sessionId]/turns/route";
import { POST as speech } from "../app/api/conversations/sessions/[sessionId]/turns/[turnId]/speech/route";
import { GET as speechProviders } from "../app/api/speech/providers/route";
import { GET as learningReport } from "../app/api/child-profiles/[profileId]/learning-report/route";
import { GET as profileSessions } from "../app/api/child-profiles/[profileId]/sessions/route";
function request(
  path = "/api/auth/demo",
  options: { body?: string; origin?: string; header?: string; type?: string; method?: string } = {},
) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: options.method || "POST",
    headers: {
      Origin: options.origin ?? "http://localhost:3000",
      "X-TalkyTown-Request": options.header ?? "1",
      "Content-Type": options.type ?? "application/json",
    },
    ...(options.body === undefined ? {} : { body: options.body }),
  });
}
beforeEach(() => {
  state.token = "test-token";
  vi.stubEnv("WEB_APP_ORIGIN", "http://localhost:3000");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => Response.json({ ok: true })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("actual BFF Route Handlers", () => {
  it("accepts empty login, strips token and sets a bounded HttpOnly cookie, without provider mutations", async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json({
        accessToken: "secret-jwt",
        expiresIn: 9000,
        user: { id: "adult", role: "adult" },
      }),
    );
    const response = await login(request(), none);
    expect(await response.json()).toEqual({
      user: { id: "adult", role: "adult" },
      expiresIn: 7200,
    });
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=7200");
    expect(response.headers.get("set-cookie")).not.toContain("Secure");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toMatch(/\/auth\/demo$/);
  });
  it("sets Secure on HTTPS and forwards no adult token to public login", async () => {
    vi.stubEnv("WEB_APP_ORIGIN", "https://talky.test");
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ accessToken: "secret", expiresIn: 7200, user: { id: "adult" } }),
    );
    const response = await login(request("/api/auth/demo", { origin: "https://talky.test" }), none);
    expect(response.headers.get("set-cookie")).toContain("Secure");
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.headers).not.toHaveProperty("Authorization");
  });
  it("forwards only the address the trusted proxy appended, so the API can rate-limit per visitor", async () => {
    const forwarded = (value?: string) =>
      new NextRequest("http://localhost:3000/api/auth/demo", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "X-TalkyTown-Request": "1",
          "Content-Type": "application/json",
          ...(value === undefined ? {} : { "X-Forwarded-For": value }),
        },
      });
    const sent = () =>
      (vi.mocked(fetch).mock.calls.at(-1)?.[1]?.headers ?? {}) as Record<string, string>;
    const cases: [string, string][] = [
      ["203.0.113.7", "203.0.113.7"],
      ["2001:db8::1", "2001:db8::1"],
      // Everything before the last entry is what the visitor claimed: garbage, spoofs, other hops.
      ["x, 203.0.113.7", "203.0.113.7"],
      ["198.51.100.1, evil: 1, 203.0.113.7", "203.0.113.7"],
      ["1.1.1.1, 2.2.2.2,  203.0.113.7 ", "203.0.113.7"],
    ];
    for (const [header, expected] of cases) {
      await login(forwarded(header), none);
      expect(sent()["X-Forwarded-For"], header).toBe(expected);
    }
    // No usable address: a separate bucket for unknown clients, never the web container's own.
    for (const value of [
      undefined,
      "",
      "evil, injected: 1",
      "203.0.113.7, <script>",
      "203.0.113.7,",
      "1.2.3.4,".padEnd(300, "1"),
    ]) {
      await login(forwarded(value), none);
      expect(sent()["X-Forwarded-For"], String(value)).toBe(UNKNOWN_CLIENT);
    }
  });
  it("passes the credentials body and a 429 through with its controlled code", async () => {
    vi.mocked(fetch).mockResolvedValue(Response.json({ code: "RATE_LIMITED" }, { status: 429 }));
    const response = await login(
      request("/api/auth/demo", { body: JSON.stringify({ email: "a@b.c", password: "pw" }) }),
      none,
    );
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ code: "RATE_LIMITED" });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({ email: "a@b.c", password: "pw" }),
    );
  });
  it.each([
    ["https://evil.test", "1", "application/json", 403],
    ["http://localhost:3000", "", "application/json", 403],
    ["http://localhost:3000", "1", "text/plain", 415],
  ])("rejects invalid transport %s %s %s", async (origin, header, type, status) => {
    expect((await login(request("/api/auth/demo", { origin, header, type }), none)).status).toBe(
      status,
    );
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects required empty body, malformed JSON and oversized body", async () => {
    for (const body of [undefined, "{", "null", "[]", "x".repeat(17000)])
      expect(
        (
          await message(request("/api/messages", { body }), {
            params: Promise.resolve({ sessionId: "session" }),
          })
        ).status,
      ).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("supports bodyless end, provider test, and logout", async () => {
    expect(
      (await end(request(), { params: Promise.resolve({ sessionId: "opaque-session" }) })).status,
    ).toBe(200);
    expect(
      (await testProvider(request(), { params: Promise.resolve({ providerType: "mock" }) })).status,
    ).toBe(200);
    expect(vi.mocked(fetch).mock.calls.every((call) => call[1]?.body === undefined)).toBe(true);
    const response = await logout(request(), none);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("rejects missing auth and clears a rejected token; sanitizes backend errors", async () => {
    state.token = undefined;
    let response = await profiles(request("/api/child-profiles", { method: "GET" }), none);
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(fetch).not.toHaveBeenCalled();
    state.token = "expired";
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ code: "UNAUTHORIZED", raw: "private" }, { status: 401 }),
    );
    response = await profiles(request("/api/child-profiles", { method: "GET" }), none);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ code: "UNAUTHORIZED" });
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });
  it("forwards immutable UUID/body, encoded session and only allowed pagination params", async () => {
    const body = JSON.stringify({ requestId: "uuid", message: "dog", inputMode: "text" });
    await message(request("/api/message", { body }), {
      params: Promise.resolve({ sessionId: "a/b" }),
    });
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toContain("a%2Fb/messages");
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.body).toBe(body);
    await turns(
      request("/api/turns?cursor=turn&limit=50&url=https://evil.test", { method: "GET" }),
      { params: Promise.resolve({ sessionId: "s" }) },
    );
    expect(vi.mocked(fetch).mock.calls[1]?.[0]).toMatch(/turns\?cursor=turn&limit=50$/);
  });
  it("proxies the read-only session summary with the adult token and encoded id", async () => {
    await summary(request("/api/summary", { method: "GET" }), {
      params: Promise.resolve({ sessionId: "a/b" }),
    });
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toMatch(/\/conversations\/sessions\/a%2Fb\/summary$/);
    expect(init).toMatchObject({
      method: "GET",
      headers: { Authorization: "Bearer test-token" },
    });
    state.token = undefined;
    expect((await summary(request("/api/summary", { method: "GET" }), none)).status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("proxies the learning report with only weekStart, the encoded profile and the adult token", async () => {
    await learningReport(
      request("/api/report?weekStart=2026-12-07&limit=9&url=https://evil.test", {
        method: "GET",
      }),
      { params: Promise.resolve({ profileId: "a/b" }) },
    );
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toMatch(/\/child-profiles\/a%2Fb\/learning-report\?weekStart=2026-12-07$/);
    expect(init).toMatchObject({ method: "GET", headers: { Authorization: "Bearer test-token" } });
    await learningReport(request("/api/report", { method: "GET" }), {
      params: Promise.resolve({ profileId: "p" }),
    });
    expect(vi.mocked(fetch).mock.calls[1]?.[0]).toMatch(/\/child-profiles\/p\/learning-report$/);
    state.token = undefined;
    expect(
      (
        await learningReport(request("/api/report", { method: "GET" }), {
          params: Promise.resolve({ profileId: "p" }),
        })
      ).status,
    ).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("proxies the adult session list with only cursor and limit and relays controlled errors", async () => {
    await profileSessions(
      request("/api/sessions?cursor=s1&limit=20&weekStart=x&url=https://evil.test", {
        method: "GET",
      }),
      { params: Promise.resolve({ profileId: "a/b" }) },
    );
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toMatch(/\/child-profiles\/a%2Fb\/sessions\?cursor=s1&limit=20$/);
    expect(init).toMatchObject({ method: "GET", headers: { Authorization: "Bearer test-token" } });
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ code: "INVALID_CURSOR", raw: "private" }, { status: 400 }),
    );
    const response = await profileSessions(request("/api/sessions?cursor=zz", { method: "GET" }), {
      params: Promise.resolve({ profileId: "p" }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: "INVALID_CURSOR" });
    expect(response.headers.get("cache-control")).toContain("no-store");
    state.token = undefined;
    expect(
      (
        await profileSessions(request("/api/sessions", { method: "GET" }), {
          params: Promise.resolve({ profileId: "p" }),
        })
      ).status,
    ).toBe(401);
  });
  it("returns controlled no-store failures without rejected text", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("private provider content"));
    const response = await profiles(request("/api/child-profiles", { method: "GET" }), none);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "BACKEND_UNAVAILABLE" });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it("uses configured operation timeout and treats an ambiguous timeout as retryable", async () => {
    vi.stubEnv("BFF_OPERATION_TIMEOUT_MS", "5");
    vi.mocked(fetch).mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new Error("abort"))),
        ),
    );
    const response = await end(request(), { params: Promise.resolve({ sessionId: "session" }) });
    expect(response.status).toBe(504);
    expect(await response.json()).toEqual({ code: "BACKEND_TIMEOUT" });
  });
  it("passes server speech audio through without caching and keeps JSON errors", async () => {
    const context = { params: Promise.resolve({ sessionId: "s/1", turnId: "t 1" }) };
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(new Uint8Array([82, 73, 70, 70]), {
        headers: { "Content-Type": "audio/wav" },
      }),
    );
    const ok = await speech(
      request("/api/x", { body: JSON.stringify({ provider: "kokoro" }) }),
      context,
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("audio/wav");
    expect(ok.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await ok.arrayBuffer())).toEqual(new Uint8Array([82, 73, 70, 70]));
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toMatch(/\/conversations\/sessions\/s%2F1\/turns\/t%201\/speech$/);
    expect(init?.headers).toMatchObject({ Authorization: "Bearer test-token" });
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response("<html>", { headers: { "Content-Type": "text/html" } }),
    );
    const html = await speech(request("/api/x", { body: "{}" }), context);
    expect(html.status).toBe(502);
    expect(await html.json()).toEqual({ code: "INVALID_RESPONSE" });
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({ code: "SPEECH_BUSY", detail: "x" }, { status: 429 }),
    );
    const busy = await speech(request("/api/x", { body: "{}" }), context);
    expect(busy.status).toBe(429);
    expect(await busy.json()).toEqual({ code: "SPEECH_BUSY" });
    const rejected = await speech(
      request("/api/x", { body: "{}", origin: "https://evil.test" }),
      context,
    );
    expect(rejected.status).toBe(403);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("aborts the upstream speech request when the browser aborts", async () => {
    let upstream: AbortSignal | undefined;
    vi.mocked(fetch).mockImplementationOnce(
      (_url, init) =>
        new Promise((_, reject) => {
          upstream = init?.signal ?? undefined;
          upstream?.addEventListener("abort", () => reject(upstream?.reason));
        }),
    );
    const browser = new AbortController();
    const pending = speech(
      new NextRequest("http://localhost:3000/api/x", {
        method: "POST",
        signal: browser.signal,
        headers: {
          Origin: "http://localhost:3000",
          "X-TalkyTown-Request": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ provider: "kokoro" }),
      }),
      { params: Promise.resolve({ sessionId: "s", turnId: "t" }) },
    );
    await vi.waitFor(() => expect(upstream).toBeDefined());
    expect(upstream?.aborted).toBe(false);
    browser.abort();
    expect(upstream?.aborted).toBe(true);
    const response = await pending;
    expect(response.status).toBe(499);
    expect(await response.json()).toEqual({ code: "CLIENT_CLOSED" });
  });
  it("proxies the read-only speech provider list", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ items: [] }));
    const response = await speechProviders(
      request("/api/speech/providers", { method: "GET" }),
      none,
    );
    expect(await response.json()).toEqual({ items: [] });
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toMatch(/\/speech\/providers$/);
  });
});
