import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const monorepoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Applied to every route. The microphone stays available to this origin for voice input
// (ADR 0015); camera and geolocation are never needed.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
];

/** @type {import("next").NextConfig} */
const nextConfig = {
  transpilePackages: ["@talkytown/shared"],
  // Trace files from the monorepo root so the standalone bundle includes workspace packages.
  outputFileTracingRoot: monorepoRoot,
  // The Docker image sets NEXT_OUTPUT=standalone. Local `next start` (E2E, `pnpm start`) keeps the
  // default output because Next warns that `next start` does not serve a standalone build.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" } : {}),
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Agent instructions live in the root AGENTS.md: keep `next dev` from writing its own blocks.
  agentRules: false,
  // Dependabot and `pnpm audit` in CI report vulnerable versions, without interrupting a build.
  experimental: { agentUpgrade: false },
};

export default nextConfig;
