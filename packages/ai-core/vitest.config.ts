import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "json-summary", "lcov", "html"],
      include: ["src/**"],
      thresholds: { lines: 98, branches: 96, functions: 94, statements: 98 },
      exclude: [
        "**/*.test.{ts,tsx}",
        "**/*.spec.ts",
        "**/*.e2e-spec.ts",
        "**/dist/**",
        "**/*.d.ts",
        "**/generated/**",
      ],
    },
  },
});
