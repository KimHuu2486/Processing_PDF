// Builds the operation test page with the app's own build settings.
import { resolve } from "node:path";

import { mergeConfig } from "vitest/config";

import app from "../../vite.config.ts";

export default mergeConfig(app, {
  root: resolve("e2e/operations"),
  build: { outDir: resolve("node_modules/.tmp/operations"), emptyOutDir: true, sourcemap: false },
});
