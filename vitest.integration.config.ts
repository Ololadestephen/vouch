import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/*/src/**/*.integration.test.ts"],
    exclude: ["**/node_modules/**"],
  },
});
