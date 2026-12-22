import "server-only";
import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export const SESSION_COOKIE = "talkytown_session";
const cacheHeaders = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const maxBody = 16 * 1024;
type Params = Record<string, string>;
// Next.js passes route params as a Promise.
type Context = { params: Promise<Params> };
type ResolvedContext = { params: Params };
type Options = {
  method: "GET" | "POST" | "PUT";
  path: string | ((context: ResolvedContext) => string);
  public?: boolean;
  bodyless?: boolean;
  login?: boolean;
  logout?: boolean;
  long?: boolean;
  /** Success responses are audio, passed through without caching (Phase 9 Level 2). */
  audio?: boolean;
};
const audioTypes = ["audio/wav", "audio/mpeg"];
const maxAudio = 20 * 1024 * 1024;

export function backendUrl(path: string) {
  return new URL(path, process.env.TALKYTOWN_API_URL || "http://localhost:3001").toString();
}
/** Bucket for callers whose address is unknown; the API never sees the web container's own IP for them. */
export const UNKNOWN_CLIENT = "0.0.0.0";
/**
 * The visitor's address as the trusted reverse proxy reports it: only the last X-Forwarded-For
 * entry, the one that proxy appended itself, and only when it is an IP address. Earlier entries are
 * whatever the visitor sent, so they are never forwarded; a header that cannot be parsed must not
 * push the request into the web container's own rate-limit bucket (shared with every server-side
 * call), so it lands in a separate bucket for unknown clients.
 */
export function clientAddress(headers: Pick<Headers, "get">) {
  const last = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return last && isIP(last) ? last : UNKNOWN_CLIENT;
}
/** Headers the server-side helpers (layout identity, login mode) send so the API counts the visitor, not the web container. */
export async function forwardedHeaders(): Promise<Record<string, string>> {
  return { "X-Forwarded-For": clientAddress(await headers()) };
}
function origin() {
  return new URL(process.env.WEB_APP_ORIGIN || "http://localhost:3000").origin;
}
export function result(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: cacheHeaders });
}
function clear(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: origin().startsWith("https:"),
    path: "/",
    maxAge: 0,
  });
  return response;
}
async function readBody(request: NextRequest, bodyless: boolean) {
  if (Number(request.headers.get("content-length") || 0) > maxBody)
    throw new Error("BODY_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) {
    if (bodyless) return undefined;
    throw new Error("INVALID_BODY");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBody) {
      await reader.cancel();
      throw new Error("BODY_TOO_LARGE");
    }
    chunks.push(value);
  }
  const raw = new TextDecoder().decode(Buffer.concat(chunks));
  if (!raw.trim() && bodyless) return undefined;
  try {
    const body: unknown = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return JSON.stringify(body);
  } catch {
    throw new Error("INVALID_BODY");
  }
}
export function handler(options: Options) {
  return async (request: NextRequest, context: Context) => {
    if (options.method !== "GET") {
      if (
        request.headers.get("origin") !== origin() ||
        request.headers.get("x-talkytown-request") !== "1"
      )
        return result({ code: "ORIGIN_REJECTED" }, 403);
      if (
        request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
        "application/json"
      )
        return result({ code: "INVALID_BODY" }, 415);
    }
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!options.public && !token) return clear(result({ code: "UNAUTHORIZED" }, 401));
    let body: string | undefined;
    if (options.method !== "GET") {
      try {
        body = await readBody(request, Boolean(options.bodyless));
      } catch (error) {
        return result({ code: error instanceof Error ? error.message : "INVALID_BODY" }, 400);
      }
    }
    if (options.logout) return clear(result({ ok: true }));
    const path =
      typeof options.path === "function"
        ? options.path({ params: await context.params })
        : options.path;
    if (!path) return result({ code: "RESOURCE_NOT_FOUND" }, 404);
    const controller = new AbortController();
    const configured = Number(
      process.env[options.long ? "BFF_OPERATION_TIMEOUT_MS" : "BFF_READ_TIMEOUT_MS"],
    );
    const timeout =
      Number.isFinite(configured) && configured > 0 ? configured : options.long ? 150000 : 10000;
    const timer = setTimeout(() => controller.abort(), timeout);
    // Audio synthesis holds the speech sidecar's only CPU slot: when the browser gives up
    // (Stop, navigation, its own timeout) abort upstream too, so the API frees it at once.
    const signal = options.audio
      ? AbortSignal.any([controller.signal, request.signal])
      : controller.signal;
    try {
      const upstream = await fetch(backendUrl(path), {
        method: options.method,
        body,
        cache: "no-store",
        redirect: "error",
        signal,
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": clientAddress(request.headers),
          ...(token && !options.public ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (options.audio && upstream.ok) {
        const type = upstream.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
        const audio = Buffer.from(await upstream.arrayBuffer());
        if (!audioTypes.includes(type) || !audio.byteLength || audio.byteLength > maxAudio)
          return result({ code: "INVALID_RESPONSE" }, 502);
        return new NextResponse(audio, {
          status: 200,
          headers: { ...cacheHeaders, "Content-Type": type, "X-Content-Type-Options": "nosniff" },
        });
      }
      let data: Record<string, unknown>;
      try {
        const value: unknown = await upstream.json();
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
        data = value as Record<string, unknown>;
      } catch {
        return result({ code: "INVALID_RESPONSE" }, 502);
      }
      if (!upstream.ok) {
        const code =
          typeof data.code === "string" && /^[A-Z_]+$/.test(data.code)
            ? data.code
            : "BACKEND_ERROR";
        const response = result(
          {
            code,
            ...(Number.isInteger(data.activeSessionCount)
              ? { activeSessionCount: data.activeSessionCount }
              : {}),
          },
          upstream.status,
        );
        return upstream.status === 401 ? clear(response) : response;
      }
      if (options.login) {
        if (
          typeof data.accessToken !== "string" ||
          !data.user ||
          typeof data.expiresIn !== "number"
        )
          return result({ code: "INVALID_RESPONSE" }, 502);
        const response = result({
          user: data.user,
          expiresIn: Math.min(7200, Math.max(0, data.expiresIn)),
        });
        response.cookies.set(SESSION_COOKIE, data.accessToken, {
          httpOnly: true,
          sameSite: "lax",
          secure: origin().startsWith("https:"),
          path: "/",
          maxAge: Math.min(7200, Math.max(0, data.expiresIn)),
        });
        return response;
      }
      return result(data, upstream.status);
    } catch {
      // Nobody reads this response; the status only keeps logs honest.
      if (options.audio && request.signal.aborted && !controller.signal.aborted)
        return result({ code: "CLIENT_CLOSED" }, 499);
      return result(
        { code: controller.signal.aborted ? "BACKEND_TIMEOUT" : "BACKEND_UNAVAILABLE" },
        controller.signal.aborted ? 504 : 503,
      );
    } finally {
      clearTimeout(timer);
    }
  };
}
export function segment(value: string | undefined) {
  return encodeURIComponent(value || "");
}
export function provider(value: string | undefined) {
  return ["mock", "openai-compatible-cloud", "local-openai-compatible"].includes(value || "")
    ? value
    : undefined;
}
