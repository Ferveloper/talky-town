/** @type {import("next").NextConfig} */
const nextConfig = {
  transpilePackages: ["@talkytown/shared"],
  // Agent instructions live in the root AGENTS.md: keep `next dev` from writing its own blocks.
  agentRules: false,
  // Dependabot and `pnpm audit` in CI report vulnerable versions, without interrupting a build.
  experimental: { agentUpgrade: false },
};

export default nextConfig;
