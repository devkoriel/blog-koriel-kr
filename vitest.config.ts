import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.ts", "tests/content/**/*.test.ts"],
        },
      },
      {
        // Reads the built site, so it needs `pnpm build` first.
        extends: true,
        test: {
          name: "dist",
          environment: "node",
          include: ["tests/dist/**/*.test.ts"],
        },
      },
    ],
  },
});
