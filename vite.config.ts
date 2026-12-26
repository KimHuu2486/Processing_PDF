import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";

import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

import { NOTICES_FILE, serviceWorker } from "./src/offline/buildPlugin";
import { allowApiOrigin, parseApiOrigin } from "./src/platform/csp";
import { thirdPartyNotices } from "./src/platform/thirdPartyNotices";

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

const CONTENT_TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
};

/** Ships files under a fixed name, in the build and on the dev server: a copy, or text made by a function. */
function copiedFiles(files: ReadonlyMap<string, string | (() => string)>): Plugin {
  const read = (file: string | (() => string)) => (typeof file === "string" ? readFileSync(file) : file());
  let base = "/";
  return {
    name: "copied-files",
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? "").split("?")[0];
        const file = files.get(path.startsWith(base) ? path.slice(base.length) : path.slice(1));
        if (!file) return next();
        response.setHeader("Content-Type", CONTENT_TYPES[extname(path)] ?? "application/octet-stream");
        response.end(read(file));
      });
    },
    generateBundle() {
      for (const [fileName, file] of files) {
        this.emitFile({ type: "asset", fileName, source: read(file) });
      }
    },
  };
}

const PDFJS_ROOT = "node_modules/pdfjs-dist";

/**
 * The decoders, CMaps, fonts and colour profile that PDF.js fetches on demand
 * under pdfjs/<version>/. QuickJS is left out: it runs scripts found in PDFs,
 * which this app never does.
 */
function pdfJsAssets(): [string, string][] {
  const { version } = JSON.parse(readFileSync(join(PDFJS_ROOT, "package.json"), "utf8")) as {
    version: string;
  };
  return ["cmaps", "iccs", "standard_fonts", "wasm"].flatMap((folder) =>
    readdirSync(join(PDFJS_ROOT, folder))
      .filter((name) => !name.startsWith("quickjs"))
      .map((name): [string, string] => [
        `pdfjs/${version}/${folder}/${name}`,
        join(PDFJS_ROOT, folder, name),
      ]),
  );
}

const appFiles = new Map<string, string | (() => string)>([
  ...pdfJsAssets(),
  // A classic script, so the theme is set before the first paint. The page policy forbids inline ones.
  ["theme-bootstrap.js", "src/ui/theme/theme-bootstrap.js"],
  ["licenses/IBM-Plex-Sans-OFL.txt", "src/ui/fonts/IBM-Plex-Sans-OFL.txt"],
  ["licenses/Be-Vietnam-Pro-OFL.txt", "src/pdf/fonts/OFL.txt"],
  ["licenses/Dancing-Script-OFL.txt", "src/features/sign/fonts/OFL.txt"],
  [NOTICES_FILE, () => thirdPartyNotices(import.meta.dirname)],
]);

export default defineConfig({
  // Relative URLs plus hash routes: one artifact works at "/" and under a repository path.
  base: "./",
  plugins: [react(), tailwindcss(), apiOriginCsp(), copiedFiles(appFiles), serviceWorker(import.meta.dirname)],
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
    // Heavy PDF tests come close to the default of 5 seconds on CI runners.
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/main.tsx", "src/**/*.d.ts"],
    },
  },
});
