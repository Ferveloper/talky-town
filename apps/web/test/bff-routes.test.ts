import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({ token: "test-token" as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: () => ({ get: () => (state.token ? { value: state.token } : undefined) }),
  headers: () => new Headers(),
}));
import * as providers from "../app/api/ai-providers/route";
import * as activeProvider from "../app/api/ai-providers/active/route";
import * as providerConfig from "../app/api/ai-providers/[providerType]/config/route";
import * as providerTest from "../app/api/ai-providers/[providerType]/test/route";
import * as session from "../app/api/auth/session/route";
import * as avatars from "../app/api/avatars/route";
import * as profile from "../app/api/child-profiles/[profileId]/route";
import * as missions from "../app/api/child-profiles/[profileId]/missions/route";
import * as progress from "../app/api/child-profiles/[profileId]/progress/route";
import * as sessions from "../app/api/child-profiles/[profileId]/sessions/route";
import * as start from "../app/api/conversations/sessions/route";
import * as conversation from "../app/api/conversations/sessions/[sessionId]/route";
import * as turns from "../app/api/conversations/sessions/[sessionId]/turns/route";

type Handler = (
  request: NextRequest,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;
/** route module, method, route params, path the API must receive */
const routes: [string, object, "GET" | "POST" | "PUT", Record<string, string>, string][] = [
  ["provider list", providers, "GET", {}, "/ai-providers"],
  ["active provider", activeProvider, "PUT", {}, "/ai-providers/active"],
  [
    "provider configuration",
    providerConfig,
    "PUT",
    { providerType: "openai-compatible-cloud" },
    "/ai-providers/openai-compatible-cloud/config",
  ],
  ["provider test", providerTest, "POST", { providerType: "mock" }, "/ai-providers/mock/test"],
  ["adult session", session, "GET", {}, "/auth/me"],
  ["avatars", avatars, "GET", {}, "/avatars"],
  // Identifiers are encoded, so one can never climb to another API path.
  ["profile", profile, "GET", { profileId: "a/../b" }, "/child-profiles/a%2F..%2Fb"],
  ["missions", missions, "GET", { profileId: "p1" }, "/child-profiles/p1/missions"],
  ["progress", progress, "GET", { profileId: "p1" }, "/child-profiles/p1/progress"],
  ["session list", sessions, "GET", { profileId: "p1" }, "/child-profiles/p1/sessions"],
  ["session start", start, "POST", {}, "/conversations/sessions"],
  ["conversation", conversation, "GET", { sessionId: "s1" }, "/conversations/sessions/s1"],
  ["turns", turns, "GET", { sessionId: "s1" }, "/conversations/sessions/s1/turns"],
];
const body = JSON.stringify({ value: 1 });
function call(route: object, method: string, params: Record<string, string>) {
  const handler = (route as Record<string, Handler>)[method]!;
  return handler(
    new NextRequest("http://localhost:3000/api/any", {
      method,
      headers: {
        Origin: "http://localhost:3000",
        "X-TalkyTown-Request": "1",
        "Content-Type": "application/json",
      },
      ...(method === "GET" ? {} : { body }),
    }),
    { params: Promise.resolve(params) },
  );
}

beforeEach(() => {
  state.token = "test-token";
  vi.stubEnv("WEB_APP_ORIGIN", "http://localhost:3000");
  vi.stubEnv("TALKYTOWN_API_URL", "http://api.internal:3001");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => Response.json({ ok: true })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("BFF route table", () => {
  it.each(routes)(
    "%s reaches only its API path, with the adult token",
    async (_name, route, method, params, path) => {
      // The module exposes this method and nothing else.
      expect(Object.keys(route).filter((key) => key !== "dynamic")).toEqual([method]);
      expect((await call(route, method, params)).status).toBe(200);
      expect(fetch).toHaveBeenCalledTimes(1);
      const [url, init] = vi.mocked(fetch).mock.calls[0]!;
      expect(url).toBe(`http://api.internal:3001${path}`);
      expect(init).toMatchObject({
        method,
        body: method === "GET" ? undefined : body,
        headers: { Authorization: "Bearer test-token" },
      });
    },
  );

  it.each(routes)("%s needs a session", async (_name, route, method, params) => {
    state.token = undefined;
    const response = await call(route, method, params);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ code: "UNAUTHORIZED" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["configuration", providerConfig, "PUT"],
    ["test", providerTest, "POST"],
  ])("provider %s answers 404 for an unknown provider", async (_name, route, method) => {
    for (const providerType of ["", "..", "openai", "mock/../active"]) {
      const response = await call(route, method, { providerType });
      expect(response.status, providerType).toBe(404);
      expect(await response.json()).toEqual({ code: "RESOURCE_NOT_FOUND" });
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
