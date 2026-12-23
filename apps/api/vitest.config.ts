import { defineConfig } from "vitest/config";
import { nestMetadataPlugin } from "./vitest-transform";
export default defineConfig({
  plugins: [nestMetadataPlugin()],
  test: {
    environment: "node",
    include: ["test/**/*.spec.ts", "test/**/*.e2e-spec.ts"],
    exclude: ["test/domain-database.spec.ts", "test/**/*.database-spec.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "json-summary", "lcov", "html"],
      include: ["src/**"],
      thresholds: { lines: 98, branches: 83, functions: 97, statements: 98 },
      exclude: [
        "**/*.test.{ts,tsx}",
        "**/*.spec.ts",
        "**/*.e2e-spec.ts",
        "**/dist/**",
        "**/*.d.ts",
        "**/generated/**",
        "src/main.ts",
      ],
    },
    env: {
      JWT_SECRET: "talkytown-deterministic-test-secret-32-characters",
      NODE_ENV: "test",
      // Suites share one client address; rate-limit tests lower these themselves.
      RATE_LIMIT_GLOBAL_PER_MINUTE: "100000",
      RATE_LIMIT_LOGIN_PER_MINUTE: "100000",
      RATE_LIMIT_TURNS_PER_MINUTE: "100000",
      AI_CLOUD_API_KEY: "",
      AI_LOCAL_API_KEY: "",
    },
  },
});
