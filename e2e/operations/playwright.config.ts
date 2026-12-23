// Browser tests for operations that no screen uses yet. They run the real job
// runner and worker from a small page, built like the app.
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4186);
const serve = "node e2e/support/static-server.ts";

export default defineConfig({
  testDir: ".",
  testMatch: "*.ops.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  timeout: 90_000,
  reporter: "list",
  outputDir: "../../test-results/operations",
  use: { baseURL: `http://127.0.0.1:${port}/` },
  webServer: {
    command: process.env.E2E_SKIP_BUILD ? serve : `npx vite build --config e2e/operations/vite.config.ts && ${serve}`,
    cwd: "../..",
    url: `http://127.0.0.1:${port}/`,
    env: { E2E_PORT: String(port), E2E_DIST: "node_modules/.tmp/operations" },
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
});
