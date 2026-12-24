import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

const read = (path: string) => readFileSync(path, "utf8");

test("the CI browser container matches the installed Playwright version", () => {
  const { version } = JSON.parse(read("node_modules/@playwright/test/package.json")) as { version: string };
  expect(read(".github/workflows/ci.yml")).toContain(`mcr.microsoft.com/playwright:v${version}-noble`);
});

test("Dependabot watches the web app, the backend, its image and the workflows", () => {
  const config = read(".github/dependabot.yml");
  const watched = [...config.matchAll(/package-ecosystem: (\S+)\n\s+directory: (\S+)/g)].map(([, kind, folder]) => `${kind} ${folder}`);
  expect(watched.sort()).toEqual(["docker /backend", "github-actions /", "npm /", "pip /backend"]);
});

test("Pages deploys the artifact that CI tested, without building again", () => {
  const pages = read(".github/workflows/pages.yml");
  expect(pages).toContain("uses: ./.github/workflows/ci.yml");
  expect(pages).toContain("actions/download-artifact");
  expect(pages).not.toContain("npm run build");
});
