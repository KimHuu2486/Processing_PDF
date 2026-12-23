import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

import { allowApiOrigin, parseApiOrigin } from "./src/platform/csp";

const pagesBase = process.env.VITE_BASE_PATH ?? "/processing-pdf/";

/** Adds the backend origin to the page's CSP, only when one is configured. */
function apiOriginCsp(): Plugin {
  let origin: string | undefined;
  return {
    name: "api-origin-csp",
    configResolved(config) {
      origin = parseApiOrigin(config.env.VITE_API_ORIGIN);
    },
    transformIndexHtml: (html) => allowApiOrigin(html, origin),
  };
}

export default defineConfig({
  base: pagesBase,
  plugins: [react(), tailwindcss(), apiOriginCsp()],
  build: {
    target: "es2022",
    sourcemap: true,
  },
  worker: {
    format: "es",
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/main.tsx", "src/**/*.d.ts"],
    },
  },
});
