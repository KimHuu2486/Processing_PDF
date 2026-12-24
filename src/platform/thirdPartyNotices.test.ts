// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { thirdPartyNotices } from "./thirdPartyNotices";

describe("the notices of the libraries", () => {
  const text = thirdPartyNotices(".");

  it("name every library of the app with its licence", () => {
    const { dependencies } = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies: Record<string, string> };
    for (const name of Object.keys(dependencies)) expect(text, name).toMatch(new RegExp(`^${name} \\d`, "m"));
    // Installed for others, not named in package.json.
    expect(text).toMatch(/^scheduler \d/m);
    expect(text).toContain("Copyright (c) Meta Platforms, Inc. and affiliates.");
    expect(text).toContain("Apache License");
  });

  it("leave out what only the developers use", () => {
    expect(text).not.toMatch(/^(vite|vitest|eslint|typescript) \d/m);
  });
});
