import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

const read = (path: string) => readFileSync(path, "utf8");

test("Dependabot watches the web app, the backend, its image and the workflows", () => {
  const config = read(".github/dependabot.yml");
  const watched = [...config.matchAll(/package-ecosystem: (\S+)\n\s+directory: (\S+)/g)].map(([, kind, folder]) => `${kind} ${folder}`);
  expect(watched.sort()).toEqual(["docker /backend", "github-actions /", "npm /", "pip /backend"]);
});

test("CI checks pull requests and main", () => {
  const ci = read(".github/workflows/ci.yml");
  expect(ci).toContain("pull_request:");
  expect(ci).toMatch(/push:\n\s+branches: \[main\]/);
});
