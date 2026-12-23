import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const bootstrap = "src/ui/theme/theme-bootstrap.js";

/** Same rules as the app, so an inline script would fail here too. */
const policy =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'";

/** Vite does not bundle classic scripts, so copy the theme script as it is. */
function galleryPage(): Plugin {
  return {
    name: "ui-gallery-page",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: bootstrap,
        source: readFileSync(`${root}/${bootstrap}`),
      });
    },
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: policy },
        injectTo: "head-prepend",
      },
    ],
  };
}

/** Builds the gallery for its browser tests, away from the app's `dist`. */
export default defineConfig({
  root,
  base: "/",
  plugins: [react(), tailwindcss(), galleryPage()],
  build: {
    outDir: `${root}/node_modules/.cache/ui-gallery`,
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: { input: `${root}/ui-gallery.html` },
  },
});
