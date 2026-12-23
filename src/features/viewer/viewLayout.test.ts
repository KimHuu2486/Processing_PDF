import { describe, expect, it } from "vitest";

import {
  anchorAt,
  currentPage,
  detailRegion,
  drawRatio,
  fitScale,
  layoutPages,
  limitScale,
  nextZoom,
  PAGE_GAP,
  pointOf,
  visiblePages,
} from "./viewLayout";

const A4 = { width: 600, height: 840 };
const WIDE = { width: 840, height: 600 };
const layout = (count: number, scale = 1, rotation = 0) =>
  layoutPages(Array.from({ length: count }, () => A4), { scale, rotation, viewportWidth: 1000 });

describe("layoutPages", () => {
  it("stacks the pages, 100% being the real size at 96 pixels per inch", () => {
    const { boxes, height } = layout(2);
    expect(boxes[0]).toEqual({ left: 100, top: PAGE_GAP, width: 800, height: 1120 });
    expect(boxes[1].top).toBe(PAGE_GAP * 2 + 1120);
    expect(height).toBe(PAGE_GAP * 3 + 2240);
  });

  it("swaps the sides of a page that is turned", () => {
    expect(layout(1, 1, 90).boxes[0]).toMatchObject({ width: 1120, height: 800 });
    expect(layout(1, 1, 180).boxes[0]).toMatchObject({ width: 800, height: 1120 });
  });

  it("grows with a page that is wider than the window, and centres the others", () => {
    const { boxes, width } = layoutPages([A4, WIDE], { scale: 1, rotation: 0, viewportWidth: 500 });
    expect(width).toBe(1120 + 2 * PAGE_GAP);
    expect(boxes[1].left).toBe(PAGE_GAP);
    expect(boxes[0].left).toBe((width - 800) / 2);
  });
});

describe("visiblePages", () => {
  it("draws only the pages near the window, however long the file is", () => {
    const long = layout(5000);
    const top = long.boxes[2500].top;
    expect(visiblePages(long, top, 800, 0)).toEqual([2500, 2500]);
    expect(visiblePages(long, top, 800, 500)).toEqual([2499, 2501]);
    expect(visiblePages(long, 0, 800, 500)).toEqual([0, 1]);
    expect(visiblePages(long, long.height, 800, 0)).toEqual([4999, 4999]);
  });

  it("has nothing to draw without pages", () => {
    expect(visiblePages(layout(0), 0, 800, 0)).toEqual([0, -1]);
  });
});

describe("currentPage", () => {
  it("is the page that fills most of the window", () => {
    const pages = layout(3);
    expect(currentPage(pages, 0, 800)).toBe(0);
    expect(currentPage(pages, 500, 800)).toBe(0);
    expect(currentPage(pages, 900, 800)).toBe(1);
  });

  it("is the first of several pages that fit completely", () => {
    expect(currentPage(layout(10, 0.25), 0, 1200)).toBe(0);
  });
});

describe("anchors", () => {
  it("find the same spot of the document after a zoom", () => {
    const before = layout(5);
    const after = layout(5, 2);
    const anchor = anchorAt(before, 500, before.boxes[3].top + 280);
    expect(anchor).toEqual({ page: 3, x: 0.5, y: 0.25 });
    expect(pointOf(after, anchor)).toEqual({ x: after.boxes[3].left + 800, y: after.boxes[3].top + 560 });
  });

  it("belong to the first page above the first page", () => {
    expect(anchorAt(layout(2), 500, 0).page).toBe(0);
  });
});

describe("zoom", () => {
  const view = { width: 832, height: 592 };

  it("fits the width or the whole page, turned or not", () => {
    expect(fitScale("width", A4, 0, view)).toBeCloseTo(1);
    expect(fitScale("page", A4, 0, view)).toBeCloseTo(0.5);
    expect(fitScale("width", A4, 90, view)).toBeCloseTo(800 / 1120);
  });

  it("starts at the width of the window, but not larger than comfortable", () => {
    expect(fitScale("start", A4, 0, { width: 2000, height: 900 })).toBe(1.25);
    expect(fitScale("start", A4, 0, { width: 432, height: 900 })).toBeCloseTo(0.5);
  });

  it("steps to the next round value in each direction", () => {
    expect(nextZoom(1, 1)).toBe(1.1);
    expect(nextZoom(0.93, 1)).toBe(1);
    expect(nextZoom(0.93, -1)).toBe(0.9);
    expect(nextZoom(5, 1)).toBe(5);
    expect(nextZoom(0.1, -1)).toBe(0.1);
  });

  it("stays between the limits", () => {
    expect(limitScale(20, [A4])).toBe(5);
    expect(limitScale(0.001, [A4])).toBe(0.1);
  });

  it("stays below the height that browsers can lay out", () => {
    const many = Array.from({ length: 9000 }, () => A4);
    const scale = limitScale(5, many);
    const { height } = layoutPages(many, { scale, rotation: 0, viewportWidth: 1000 });
    expect(height).toBeLessThan(16_000_000);
    expect(scale).toBeGreaterThan(1);
  });
});

describe("drawing", () => {
  it("uses the pixels of the screen while the canvas stays within its limit", () => {
    expect(drawRatio({ width: 800, height: 1000 }, 2, 4_000_000)).toBe(2);
    const ratio = drawRatio({ width: 4000, height: 5000 }, 2, 4_000_000);
    expect(ratio * 4000 * ratio * 5000).toBeLessThanOrEqual(4_000_001);
  });

  it("takes the visible part of a large page, with a margin, for the sharp layer", () => {
    const box = { left: 100, top: 1000, width: 4000, height: 5000 };
    const view = { left: 500, top: 1500, width: 800, height: 600 };
    expect(detailRegion(box, view, 100)).toEqual({ x: 300, y: 400, width: 1000, height: 800 });
    expect(detailRegion(box, { ...view, left: 0, top: 800 }, 0)).toEqual({ x: 0, y: 0, width: 700, height: 400 });
    expect(detailRegion(box, { ...view, top: 9000 }, 0)).toBeNull();
  });
});
