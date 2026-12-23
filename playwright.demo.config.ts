import { defineConfig, devices } from "@playwright/test";

// Public verification of a deployed demo (apps/web/e2e/demo-public.spec.ts): no local stack.
// DEMO_RESOLVE_IP pins the host to a public address, for a check run from the demo host itself.
const resolveIp = process.env.DEMO_RESOLVE_IP;
const host = process.env.DEMO_BASE_URL ? new URL(process.env.DEMO_BASE_URL).hostname : "";
export default defineConfig({
  testDir: "./apps/web/e2e",
  testMatch: "demo-public.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  reporter: [["list"]],
  use: {
    baseURL: process.env.DEMO_BASE_URL,
    trace: "off",
    screenshot: "off",
    launchOptions: resolveIp ? { args: [`--host-resolver-rules=MAP ${host} ${resolveIp}`] } : {},
  },
  projects: [{ name: "public", use: { ...devices["Desktop Chrome"] } }],
});
