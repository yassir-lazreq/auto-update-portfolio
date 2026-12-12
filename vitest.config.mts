import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "app/**/*.test.ts", "showcase/**/*.test.mjs"],
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts"],
      exclude: [
        "lib/**/*.test.ts",
        "lib/sync.ts", // wraps next/cache runtime — covered by e2e/build verification
        "lib/projects.ts", // depends on the Next data chain
        "lib/views.ts", // file/HTTP integration
        "lib/ai.ts", // external API integration
        "lib/utils.ts", // trivial formatting helpers
        "lib/types.ts",
      ],
    },
  },
  resolve: {
    alias: {
      "@": import.meta.dirname,
    },
  },
});
