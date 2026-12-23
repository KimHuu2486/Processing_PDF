import { describe, expect, it } from "vitest";

import { clampCropMargins, moveFrame, resizeFrame } from "./cropMath";

describe("clampCropMargins", () => {
  it.each([
    [612, 792],
    [792, 612],
  ])(
    "keeps every margin valid and at least 36pt on a %ix%i page",
    (width, height) => {
      const crop = clampCropMargins(
        { left: 0, top: 0, right: 0.99, bottom: 0.99 },
        36 / width,
        36 / height,
      );

      expect(Object.values(crop).every((value) => value >= 0 && value < 1))
        .toBe(true);
      expect(width * (1 - crop.left - crop.right)).toBeGreaterThanOrEqual(36);
      expect(height * (1 - crop.top - crop.bottom)).toBeGreaterThanOrEqual(36);
    },
  );

  it("resolves opposing oversized margins without producing negatives", () => {
    const crop = clampCropMargins(
      { left: 0.8, top: 0.7, right: 0.8, bottom: 0.7 },
      0.1,
      0.1,
    );

    expect(crop).toEqual({
      left: expect.any(Number),
      top: expect.any(Number),
      right: expect.any(Number),
      bottom: expect.any(Number),
    });
    expect(crop.left).toBeGreaterThanOrEqual(0);
    expect(crop.top).toBeGreaterThanOrEqual(0);
    expect(1 - crop.left - crop.right).toBeGreaterThanOrEqual(0.1);
    expect(1 - crop.top - crop.bottom).toBeGreaterThanOrEqual(0.1);
  });
});

describe("moveFrame", () => {
  it("keeps the size and stops at the edges", () => {
    const crop = { left: 0.1, top: 0.2, right: 0.3, bottom: 0.1 };
    const moved = moveFrame(crop, 0.9, -0.9);
    expect(moved.left).toBeCloseTo(0.4);
    expect(moved.right).toBeCloseTo(0);
    expect(moved.top).toBe(0);
    expect(moved.bottom).toBeCloseTo(0.3);
  });
});

describe("resizeFrame", () => {
  const crop = { left: 0.2, top: 0.2, right: 0.2, bottom: 0.2 };
  const minimum = { width: 0.1, height: 0.1 };

  it("changes only the two sides of the corner", () => {
    const next = resizeFrame(crop, "south-east", -0.1, 0.1, minimum);
    expect(next.left).toBe(0.2);
    expect(next.top).toBe(0.2);
    expect(next.right).toBeCloseTo(0.3);
    expect(next.bottom).toBeCloseTo(0.1);
  });

  it("stops at the smallest size without pushing the opposite side", () => {
    const next = resizeFrame(crop, "north-east", -5, 5, minimum);
    expect(next.left).toBe(0.2);
    expect(next.bottom).toBe(0.2);
    expect(1 - next.left - next.right).toBeCloseTo(0.1);
    expect(1 - next.top - next.bottom).toBeCloseTo(0.1);
  });

  it("stops at the page edge", () => {
    expect(resizeFrame(crop, "north-west", -5, -5, minimum)).toMatchObject({ left: 0, top: 0 });
  });
});
