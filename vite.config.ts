import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";

import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

import { allowApiOrigin, parseApiOrigin } from "./src/platform/csp";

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

const PDFJS_ROOT = "node_modules/pdfjs-dist";
const PDFJS_ASSET_TYPES: Record<string, string> = {
  ".js": "text/javascript",
  ".wasm": "application/wasm",
};

/**
 * Ships the decoders, CMaps, fonts and colour profile that PDF.js fetches on
 * demand under pdfjs/<version>/. QuickJS is left out: it runs scripts found in
 * PDFs, which this app never does.
 */
function pdfJsAssets(): Plugin {
  const { version } = JSON.parse(readFileSync(join(PDFJS_ROOT, "package.json"), "utf8")) as {
    version: string;
  };
  const files = new Map<string, string>(
    ["cmaps", "iccs", "standard_fonts", "wasm"].flatMap((folder) =>
      readdirSync(join(PDFJS_ROOT, folder))
        .filter((name) => !name.startsWith("quickjs"))
        .map((name) => [`pdfjs/${version}/${folder}/${name}`, join(PDFJS_ROOT, folder, name)] as const),
    ),
  );
  let base = "/";
  return {
    name: "pdfjs-assets",
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? "").split("?")[0];
        const file = files.get(path.startsWith(base) ? path.slice(base.length) : path.slice(1));
        if (!file) return next();
        response.setHeader(
          "Content-Type",
          PDFJS_ASSET_TYPES[extname(file)] ?? "application/octet-stream",
        );
        response.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [fileName, file] of files) {
        this.emitFile({ type: "asset", fileName, source: readFileSync(file) });
      }
    },
  };
}

export default defineConfig({
  // Relative URLs plus hash routes: one artifact works at "/" and under a repository path.
  base: "./",
  plugins: [react(), tailwindcss(), apiOriginCsp(), pdfJsAssets()],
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
