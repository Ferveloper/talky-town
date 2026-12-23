import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { AdultIdentity, DemoAuthMode } from "@talkytown/shared";
import { backendUrl, forwardedHeaders, SESSION_COOKIE } from "./bff";
export async function requireAdult(): Promise<AdultIdentity> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect("/login");
  try {
    const response = await fetch(backendUrl("/auth/me"), {
      headers: { Authorization: `Bearer ${token}`, ...(await forwardedHeaders()) },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 401) redirect("/login");
    if (!response.ok) throw new Error("BACKEND_UNAVAILABLE");
    return (await response.json()) as AdultIdentity;
  } catch (error) {
    if (error instanceof Error && error.message === "BACKEND_UNAVAILABLE") throw error;
    // Next redirects must propagate, including their framework digest.
    if (error && typeof error === "object" && "digest" in error) throw error;
    throw new Error("El servidor no está disponible. Vuelve a intentarlo en unos instantes.");
  }
}

/**
 * How the demo login authenticates, asked to the API on the server. Unknown (API down) shows the
 * credential form: it reveals nothing and the login itself would fail either way.
 */
export async function demoAuthMode(): Promise<DemoAuthMode> {
  try {
    const response = await fetch(backendUrl("/auth/demo/mode"), {
      headers: await forwardedHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const body = (await response.json()) as { mode?: unknown };
    return response.ok && body.mode === "open" ? "open" : "password";
  } catch {
    return "password";
  }
}
