// Browser tests of the tools that need the server, against the real backend in its container.
import { defineConfig, devices } from "@playwright/test";

import { API_ORIGIN, API_PORT, BACKEND, BACKEND_PORT } from "./origin.ts";

const port = Number(process.env.E2E_PORT ?? 4189);
const app = `http://127.0.0.1:${port}`;
const serve = "node e2e/support/static-server.ts";
const image = process.env.E2E_BACKEND_IMAGE ?? "pdf-tools-backend:e2e";

const backend = [
  `docker run --rm --name pdf-tools-e2e-${BACKEND_PORT} --memory=512m --memory-swap=512m`,
  `--publish 127.0.0.1:${BACKEND_PORT}:8000`,
  "--env PDF_TOOLS_ENVIRONMENT=development",
  `--env PDF_TOOLS_ALLOWED_ORIGINS=${app}`,
  // The proxy names another client for each test, so the real limits apply to each test alone.
  "--env PDF_TOOLS_TRUSTED_PROXY_HOPS=1",
  image,
].join(" ");

export default defineConfig({
  testDir: ".",
  testMatch: "*.server.ts",
  forbidOnly: Boolean(process.env.CI),
  // The backend runs one job at a time, and some tests fill its queue.
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "../../playwright-report" }]] : "list",
  outputDir: "../../test-results/server",
  use: { baseURL: `${app}/`, screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: [
    {
      command: process.env.E2E_SKIP_BUILD
        ? serve
        : `npx vite build --outDir node_modules/.tmp/server-app --emptyOutDir && ${serve}`,
      cwd: "../..",
      url: `${app}/`,
      env: { E2E_PORT: String(port), E2E_DIST: "node_modules/.tmp/server-app", VITE_API_ORIGIN: API_ORIGIN },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    { command: "node e2e/server/proxy.ts", cwd: "../..", port: API_PORT, reuseExistingServer: false },
    {
      // E2E_BACKEND_IMAGE names an image that already exists.
      command: process.env.E2E_BACKEND_IMAGE ? `exec ${backend}` : `docker build --quiet --tag ${image} backend && exec ${backend}`,
      cwd: "../..",
      url: `${BACKEND}/health`,
      reuseExistingServer: false,
      // Building the image for the first time downloads LibreOffice and Java.
      timeout: 900_000,
      // Without the signal the container would outlive the tests.
      gracefulShutdown: { signal: "SIGTERM", timeout: 15_000 },
    },
  ],
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", testMatch: "screens.server.ts", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } } },
    { name: "firefox", testMatch: "jobs.server.ts", use: devices["Desktop Firefox"] },
    { name: "webkit", testMatch: "jobs.server.ts", use: devices["Desktop Safari"] },
  ],
});
