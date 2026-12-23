import { defineConfig, devices } from "@playwright/test";

// Evidence capture (apps/web/e2e/capture): screenshots and a walkthrough video of a throwaway
// password-mode stack, never of the public demo. Not part of `pnpm e2e`.
export default defineConfig({
  testDir: "./apps/web/e2e/capture",
  fullyParallel: false,
  workers: 1,
  timeout: 120000,
  reporter: [["list"]],
  outputDir: "test-results/capture",
  use: { baseURL: process.env.CAPTURE_BASE_URL ?? "http://127.0.0.1:3110", trace: "off" },
  projects: [
    {
      name: "desktop",
      testMatch: "screenshots.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile",
      testMatch: "screenshots.spec.ts",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
    },
    {
      name: "walkthrough",
      testMatch: "walkthrough.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
  ],
});
