import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "json-summary", "lcov", "html"],
      include: ["app/**", "components/**", "lib/**"],
      thresholds: { lines: 75, branches: 85, functions: 76, statements: 75 },
      exclude: [
        "**/*.test.{ts,tsx}",
        "**/*.spec.ts",
        "**/*.e2e-spec.ts",
        "**/dist/**",
        "**/*.d.ts",
        "**/generated/**",
        ".next/**",
      ],
    },
  },
});
