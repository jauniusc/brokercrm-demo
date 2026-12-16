import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // The database tests build a whole Postgres in memory and apply every
    // migration; that takes a few seconds the first time.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
