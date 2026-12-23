import { describe, expect, it } from "vitest";

import { findMatches, itemRanges, joinItems, type SearchOptions } from "./textSearch";

const LOOSE: SearchOptions = { matchCase: false, matchMarks: false };
const found = (text: string, query: string, options: Partial<SearchOptions> = {}) =>
  findMatches(text, query, { ...LOOSE, ...options }).map(({ start, end }) => text.slice(start, end));

describe("findMatches", () => {
  it("ignores case and diacritics, đ included", () => {
    expect(found("Hợp đồng HỢP ĐỒNG hop dong", "hop dong")).toEqual(["Hợp đồng", "HỢP ĐỒNG", "hop dong"]);
    expect(found("hop dong", "Hợp Đồng")).toEqual(["hop dong"]);
  });

  it("respects diacritics on request", () => {
    expect(found("Hợp đồng, hop dong", "hợp đồng", { matchMarks: true })).toEqual(["Hợp đồng"]);
    expect(found("ban bạn bán", "ban", { matchMarks: true })).toEqual(["ban"]);
  });

  it("respects case on request", () => {
    expect(found("Hà Nội hà nội", "ha", { matchCase: true })).toEqual(["hà"]);
  });

  it("finds letters that the file writes as a base with separate marks", () => {
    const text = "Tiếng Việt".normalize("NFD");
    expect(found(text, "việt")).toEqual(["Việt".normalize("NFD")]);
    expect(found(text, "việt", { matchMarks: true })).toEqual(["Việt".normalize("NFD")]);
    expect(found(text, "viet", { matchMarks: true })).toEqual([]);
  });

  it("matches across line ends and repeated spaces", () => {
    expect(found("cộng  hòa\nxã hội", "hòa xã")).toEqual(["hòa\nxã"]);
    expect(found("cộng  hòa", "cộng hòa")).toEqual(["cộng  hòa"]);
  });

  it("finds words written with ligatures and soft hyphens", () => {
    expect(found("con\ufb01rm", "confirm")).toEqual(["con\ufb01rm"]);
    expect(found("ex\u00adample", "example")).toEqual(["ex\u00adample"]);
  });

  it("does not treat the query as a pattern, and finds nothing for spaces", () => {
    expect(found("a.c abc", "a.c")).toEqual(["a.c"]);
    expect(found("a b", "  ")).toEqual([]);
  });

  it("counts matches that do not overlap", () => {
    expect(found("aaaa", "aa")).toHaveLength(2);
  });
});

describe("itemRanges", () => {
  const { text, starts } = joinItems([
    { str: "Cộng ", hasEOL: false },
    { str: "hòa", hasEOL: true },
    { str: "xã hội", hasEOL: false },
  ]);

  it("joins the pieces of a page, with a line end where the file has one", () => {
    expect(text).toBe("Cộng hòa\nxã hội");
  });

  it("names the pieces that a match covers", () => {
    const [match] = findMatches(text, "cong hoa xa", LOOSE);
    expect(itemRanges(match, starts, text)).toEqual([
      { item: 0, start: 0, end: 5 },
      { item: 1, start: 0, end: 3 },
      { item: 2, start: 0, end: 2 },
    ]);
  });

  it("starts in the middle of a piece", () => {
    const [match] = findMatches(text, "hoi", LOOSE);
    expect(itemRanges(match, starts, text)).toEqual([{ item: 2, start: 3, end: 6 }]);
  });
});
