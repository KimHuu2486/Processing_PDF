import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}/`;
const serve = "node e2e/support/static-server.ts";

// Node-only helper tests and layout matrices do not need every engine.
const chromiumOnly = ["**/support/**", "**/responsive.spec.ts", "**/languages.spec.ts", "**/intake.spec.ts"];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [["blob"], ["list"]] : [["html", { open: "never" }], ["list"]],
  expect: {
    timeout: 15_000,
  },
  use: {
    baseURL,
    // Only offline.spec.ts lets the service worker in: elsewhere it would answer for the server.
    serviceWorkers: "block",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  webServer: {
    // E2E_SKIP_BUILD=1 tests the dist that already exists (CI downloads it).
    command: process.env.E2E_SKIP_BUILD ? serve : `npm run build && ${serve}`,
    url: `http://127.0.0.1:${port}/`,
    env: { E2E_PORT: String(port) },
    // Reusing a server can silently test another worktree's build.
    reuseExistingServer: Boolean(process.env.E2E_REUSE_SERVER),
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "firefox",
      testIgnore: chromiumOnly,
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "webkit",
      testIgnore: chromiumOnly,
      use: {
        ...devices["Desktop Safari"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      testIgnore: chromiumOnly,
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
});
