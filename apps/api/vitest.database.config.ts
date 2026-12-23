import { defineConfig } from "vitest/config";
import { nestMetadataPlugin } from "./vitest-transform";
export default defineConfig({
  plugins: [nestMetadataPlugin()],
  test: {
    environment: "node",
    include: ["test/domain-database.spec.ts", "test/**/*.database-spec.ts"],
    hookTimeout: 60000,
    testTimeout: 30000,
    fileParallelism: false,
    env: {
      JWT_SECRET: "talkytown-deterministic-test-secret-32-characters",
      NODE_ENV: "test",
      RATE_LIMIT_GLOBAL_PER_MINUTE: "100000",
      RATE_LIMIT_LOGIN_PER_MINUTE: "100000",
      RATE_LIMIT_TURNS_PER_MINUTE: "100000",
      AI_CLOUD_API_KEY: "",
      AI_LOCAL_API_KEY: "",
    },
  },
});
