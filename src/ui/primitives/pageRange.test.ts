import { describe, expect, it } from "vitest";

import { parsePageRange } from "./pageRange";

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
