import { describe, expect, it } from "vitest";

import { inkBounds, removePaper, strokePath } from "./ink";

/** RGBA pixels from grey levels. */
const greys = (levels: number[]) => new Uint8ClampedArray(levels.flatMap((level) => [level, level, level, 255]));
const alphas = (pixels: Uint8ClampedArray) => [...pixels].filter((_, index) => index % 4 === 3);

describe("removePaper", () => {
  it("makes paper transparent and keeps ink, also in a dim photo", () => {
    for (const paper of [250, 170]) {
      const pixels = greys([paper, paper - 8, paper, paper, paper, paper, 20, paper, paper]);
      removePaper(pixels);
      expect(alphas(pixels)).toEqual([0, 0, 0, 0, 0, 0, 255, 0, 0]);
      expect([...pixels.slice(24, 27)]).toEqual([20, 20, 20]);
    }
  });

  it("leaves soft edges half transparent", () => {
    const pixels = greys([250, 250, 250, 250, 250, 180, 20, 250]);
    removePaper(pixels);
    expect(alphas(pixels)[5]).toBeGreaterThan(40);
    expect(alphas(pixels)[5]).toBeLessThan(220);
  });
});

describe("inkBounds", () => {
  it("is the smallest box around what is visible", () => {
    const pixels = new Uint8ClampedArray(5 * 4 * 4);
    for (const [x, y] of [[1, 1], [3, 2]]) pixels[(y * 5 + x) * 4 + 3] = 255;
    expect(inkBounds(pixels, 5, 4)).toEqual({ x: 1, y: 1, width: 3, height: 2 });
    expect(inkBounds(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });
});

describe("strokePath", () => {
  it("draws a dot for a tap and a smooth line through the points", () => {
    expect(strokePath([{ x: 5, y: 6 }])).toBe("M5 6L5.01 6");
    expect(strokePath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 10 }])).toBe("M0 0Q0 0 5 0Q10 0 15 5L20 10");
  });
});
