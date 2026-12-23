import { describe, expect, it } from "vitest";

import { stateBalance } from "./contentStream";

const balance = (...parts: string[]) => stateBalance(parts.map((part) => new TextEncoder().encode(part)));

describe("stateBalance", () => {
  it("finds saved states that are never restored", () => {
    expect(balance("q 2 0 0 2 0 0 cm", "q Q")).toEqual({ missingSaves: 0, missingRestores: 1 });
  });
  it("finds restores without a saved state", () => {
    expect(balance("q Q Q 1 g Q q")).toEqual({ missingSaves: 2, missingRestores: 1 });
  });
  it("ignores letters in strings, comments and inline images", () => {
    expect(balance("(q q) Tj % q\n BI /W 1 /H 1 /BPC 8 /CS /G ID q EI")).toEqual({ missingSaves: 0, missingRestores: 0 });
  });
  it("assumes that unreadable content is balanced", () => {
    expect(balance("q ) nonsense")).toEqual({ missingSaves: 0, missingRestores: 0 });
  });
});
