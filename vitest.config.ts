import path from "path";
import { defineConfig } from "vitest/config";

// Config séparée de vite.config.ts : pas de PWA ni de plugin Lovable en test.
export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
