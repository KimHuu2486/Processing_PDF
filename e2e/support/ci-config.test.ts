import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

const read = (path: string) => readFileSync(path, "utf8");

test("the CI browser container matches the installed Playwright version", () => {
  const { version } = JSON.parse(read("node_modules/@playwright/test/package.json")) as { version: string };
  expect(read(".github/workflows/ci.yml")).toContain(`mcr.microsoft.com/playwright:v${version}-noble`);
});

test("Pages deploys the artifact that CI tested, without building again", () => {
  const pages = read(".github/workflows/pages.yml");
  expect(pages).toContain("uses: ./.github/workflows/ci.yml");
  expect(pages).toContain("actions/download-artifact");
  expect(pages).not.toContain("npm run build");
});
