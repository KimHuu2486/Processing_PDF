import { describe, expect, it } from "vitest";

import { colorsOf } from "./lineColors";

function picture(width: number, height: number, colorAt: (x: number, y: number) => [number, number, number]) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) pixels.set([...colorAt(x, y), 255], 4 * (y * width + x));
  return colorsOf(pixels, width, height);
}

describe("colorsOf", () => {
  it("tells ink from paper, also when most of the area is ink", () => {
    const heavy = picture(20, 10, (x, y) => (x > 1 && x < 18 && y > 1 && y < 8 ? [200, 0, 0] : [250, 250, 210]));
    expect(heavy).toEqual({ ink: "#c80000", paper: "#fafad2" });
  });

  it("does not mix soft edges into the ink", () => {
    expect(picture(20, 10, (x) => (x === 5 ? [0, 0, 120] : x === 6 ? [130, 130, 190] : [255, 255, 255])).ink).toBe("#000078");
    expect(picture(20, 10, (x) => (x === 5 ? [255, 255, 255] : [20, 40, 60]))).toEqual({ ink: "#ffffff", paper: "#14283c" });
  });

  it("chooses something readable when nothing is written", () => {
    expect(picture(5, 5, () => [255, 255, 255])).toEqual({ ink: "#000000", paper: "#ffffff" });
    expect(picture(5, 5, () => [10, 10, 10]).ink).toBe("#ffffff");
  });
});
