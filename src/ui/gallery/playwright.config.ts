import { fileURLToPath } from "node:url";

import { defineConfig, devices } from "@playwright/test";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const url = "http://127.0.0.1:4184/ui-gallery.html";

/** `npx playwright test -c src/ui/gallery/playwright.config.ts` */
export default defineConfig({
  testDir: ".",
  testMatch: "*.pw.ts",
  outputDir: `${root}/test-results/ui-gallery`,
  fullyParallel: true,
  workers: 2,
  reporter: "list",
  use: { baseURL: url, trace: "retain-on-failure" },
  webServer: {
    // A strict port that is never reused, so the tests cannot reach another worktree's server.
    command:
      "npx vite build -c src/ui/gallery/vite.config.ts && npx vite preview -c src/ui/gallery/vite.config.ts --host 127.0.0.1 --port 4184 --strictPort",
    cwd: root,
    url,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } },
    },
  ],
});
