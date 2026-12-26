import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

const read = (path: string) => readFileSync(path, "utf8");

test("Dependabot watches the web app, the backend, its image and the workflows", () => {
  const config = read(".github/dependabot.yml");
  const watched = [...config.matchAll(/package-ecosystem: (\S+)\n\s+directory: (\S+)/g)].map(([, kind, folder]) => `${kind} ${folder}`);
  expect(watched.sort()).toEqual(["docker /backend", "github-actions /", "npm /", "pip /backend"]);
});

test("CI checks every push and pull request, and browsers only outside a push", () => {
  const ci = read(".github/workflows/ci.yml");
  expect(ci).toContain('push:\n    branches: ["**"]');
  expect(ci).toContain("pull_request:");
  expect(ci).toContain('cron: "0 20 * * 0"');
  expect(ci.match(/if: github\.event_name != 'push'/g)).toHaveLength(3);
  // A failure must stop the run: piped away, it would skip every check and still pass.
  expect(ci).toContain('bash .github/scripts/changes.sh >> "$GITHUB_OUTPUT"\n');
});

test("a pull request checks everything, and so does main without a commit that passed", () => {
  const changes = (env: Record<string, string>) =>
    execFileSync("bash", [".github/scripts/changes.sh"], { env: { ...process.env, ...env }, encoding: "utf8" });
  for (const EVENT of ["pull_request", "schedule"]) {
    expect(changes({ EVENT })).toBe("web=true\nbackend=true\n");
  }
  for (const PASSED of ["", "1".repeat(40)]) {
    expect(changes({ EVENT: "push", REF: "refs/heads/main", PASSED })).toBe("web=true\nbackend=true\n");
  }
});

test("Render deploys main only after the checks", () => {
  const triggers = [...read("render.yaml").matchAll(/autoDeployTrigger: (\S+)/g)].map(([, value]) => value);
  expect(triggers).toEqual(["checksPass", "checksPass"]);
});
