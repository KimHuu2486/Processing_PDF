import { describe, expect, it } from "vitest";

import { parsePageRange, parsePageRanges } from "./pageRange";

describe("parsePageRange", () => {
  it.each([
    ["1-3, 8, 10-", 12, [1, 2, 3, 8, 10, 11, 12]],
    ["-2", 5, [1, 2]],
    ["3 – 1; 2", 5, [1, 2, 3]],
    ["8,1", 9, [8, 1]],
    ["2, 2, 1-3,", 5, [2, 1, 3]],
  ])("reads %j of %i pages", (text, count, pages) => {
    expect(parsePageRange(text, count)).toEqual({ ok: true, pages });
  });

  it.each([
    ["", { reason: "empty" }],
    [" , ", { reason: "empty" }],
    ["a", { reason: "syntax" }],
    ["1-2-3", { reason: "syntax" }],
    ["-", { reason: "syntax" }],
    ["1.5", { reason: "syntax" }],
    ["0", { reason: "outside", page: 0 }],
    ["2-999999999", { reason: "outside", page: 999999999 }],
    ["11-", { reason: "outside", page: 11 }],
  ])("rejects %j", (text, problem) => {
    expect(parsePageRange(text, 10)).toEqual({ ok: false, ...problem });
  });
});

describe("parsePageRanges", () => {
  it("keeps every range as typed, with overlaps and single pages", () => {
    expect(parsePageRanges("4-5, 1; 4-2, 9-", 10)).toEqual({
      ok: true,
      ranges: [{ start: 4, end: 5 }, { start: 1, end: 1 }, { start: 2, end: 4 }, { start: 9, end: 10 }],
    });
    expect(parsePageRanges("1-11", 10)).toEqual({ ok: false, reason: "outside", page: 11 });
  });
});
