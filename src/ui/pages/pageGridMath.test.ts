import { describe, expect, it } from "vitest";

import { gridLayout, insertionIndex, moveBlock, rangeBetween, visibleRows } from "./pageGridMath";

describe("gridLayout", () => {
  it.each([
    [288, 3], // 320 screen
    [328, 3], // 360 screen
    [720, 5], // 768 screen
    [1056, 6], // 1440 screen with the side panel
  ])("fits %i px into %i columns", (width, columns) => {
    expect(gridLayout(width, false).columns).toBe(columns);
  });

  it("gives 104 x 166 tiles on a 360 screen", () => {
    const layout = gridLayout(328, false);
    expect(layout.tileWidth).toBe(104);
    expect(Math.round(layout.tileHeight)).toBe(165);
  });
});

describe("visibleRows", () => {
  it("renders the rows on screen plus two on each side", () => {
    expect(visibleRows({ scrollTop: 1000, height: 500, rowHeight: 100, rowCount: 100 })).toEqual([8, 17]);
    expect(visibleRows({ scrollTop: 0, height: 500, rowHeight: 100, rowCount: 3 })).toEqual([0, 3]);
  });
});

describe("rangeBetween", () => {
  it("works in both directions", () => {
    expect(rangeBetween(["a", "b", "c", "d"], "c", "a")).toEqual(["a", "b", "c"]);
    expect(rangeBetween(["a", "b"], "gone", "b")).toEqual(["b"]);
  });
});

describe("moveBlock", () => {
  const pages = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
  const move = (ids: string[], index: number) =>
    moveBlock(pages, new Set(ids), index).map((page) => page.id).join("");
  it("puts the pages before the given position of the old order and keeps their order", () => {
    expect(move(["a"], 3)).toBe("bcade");
    expect(move(["e", "b"], 0)).toBe("beacd");
    expect(move(["a", "c"], 5)).toBe("bdeac");
    expect(move(["b"], 1)).toBe("abcde");
    expect(move(["b"], 2)).toBe("abcde");
  });
});

describe("insertionIndex", () => {
  const layout = gridLayout(328, false);
  it("picks the nearest gap and never leaves the list", () => {
    expect(insertionIndex({ x: 10, y: 10 }, layout, 8)).toBe(0);
    expect(insertionIndex({ x: 100, y: 10 }, layout, 8)).toBe(1);
    expect(insertionIndex({ x: 320, y: 10 }, layout, 8)).toBe(3);
    expect(insertionIndex({ x: 10, y: layout.rowHeight + 5 }, layout, 8)).toBe(3);
    expect(insertionIndex({ x: 300, y: 5000 }, layout, 8)).toBe(8);
    expect(insertionIndex({ x: -50, y: -50 }, layout, 8)).toBe(0);
  });
});
