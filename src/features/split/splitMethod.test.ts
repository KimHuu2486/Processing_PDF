import { describe, expect, it } from "vitest";

import { countFiles, suggestedRanges, suggestedSize, toMethod, type SplitSettings } from "./splitMethod";

const settings: SplitSettings = { kind: "ranges", ranges: "1-3, 4-", size: 2, parity: "both" };

describe("split settings", () => {
  it.each([[1, "1"], [2, "1, 2"], [3, "1-2, 3"], [9, "1-5, 6-9"]])("suggests halves of %i pages", (count, text) => {
    expect(suggestedRanges(count)).toBe(text);
    expect(toMethod({ ...settings, ranges: text }, count)).not.toBeNull();
  });

  it("suggests parts that divide the file", () => {
    expect([1, 3, 8, 100].map(suggestedSize)).toEqual([1, 1, 4, 10]);
  });

  it.each([
    ["ranges", 2],
    ["single", 5],
    ["every", 3],
    ["parity", 2],
  ] as const)("knows how many files %s makes", (kind, files) => {
    expect(countFiles(toMethod({ ...settings, kind }, 5)!, 5)).toBe(files);
  });

  it("has no method for ranges that the file does not have", () => {
    expect(toMethod(settings, 3)).toBeNull();
    expect(toMethod({ ...settings, ranges: "a" }, 9)).toBeNull();
    expect(toMethod({ ...settings, ranges: "" }, 9)).toBeNull();
  });
});
