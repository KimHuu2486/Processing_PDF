import { describe, expect, it } from "vitest";

import { boxAround, centeredBox, fitBox, moveBox, resizeBox, findFreePlace } from "./boxMath";

const page = { width: 600, height: 800 };
const box = { x: 100, y: 200, width: 200, height: 50 };

describe("moveBox", () => {
  it("moves and stops at the edges of the page", () => {
    expect(moveBox(box, 10, -20, page)).toEqual({ ...box, x: 110, y: 180 });
    expect(moveBox(box, -500, 5000, page)).toEqual({ ...box, x: 0, y: 750 });
  });
});

describe("resizeBox", () => {
  it("keeps the opposite corner in place", () => {
    expect(resizeBox(box, "south-east", 20, 10, page)).toEqual({ x: 100, y: 200, width: 220, height: 60 });
    expect(resizeBox(box, "north-west", 20, 10, page)).toEqual({ x: 120, y: 210, width: 180, height: 40 });
  });

  it("stops at the edges and at the smallest size", () => {
    expect(resizeBox(box, "south-east", 9000, 9000, page)).toEqual({ x: 100, y: 200, width: 500, height: 600 });
    expect(resizeBox(box, "north-west", 9000, 9000, page, { minimum: 6 })).toEqual({ x: 294, y: 244, width: 6, height: 6 });
  });

  it("keeps the proportions on request, also at an edge", () => {
    expect(resizeBox(box, "south-east", 100, 0, page, { keepsAspect: true })).toEqual({ x: 100, y: 200, width: 300, height: 75 });
    const large = resizeBox(box, "north-east", 9000, 0, page, { keepsAspect: true });
    expect(large.width / large.height).toBeCloseTo(4);
    expect(large.x + large.width).toBeCloseTo(600);
    expect(large.y + large.height).toBeCloseTo(250);
    const small = resizeBox(box, "south-east", -9000, 0, page, { keepsAspect: true, minimum: 10 });
    expect(small).toEqual({ x: 100, y: 200, width: 40, height: 10 });
  });
});

describe("placing", () => {
  it("draws a box between two points in any direction, inside the page", () => {
    expect(boxAround({ x: 50, y: 60 }, { x: -10, y: 20 }, page)).toEqual({ x: 0, y: 20, width: 50, height: 40 });
  });

  it("centres a box on a point without leaving the page", () => {
    expect(centeredBox({ x: 300, y: 400 }, { width: 100, height: 20 }, page)).toEqual({ x: 250, y: 390, width: 100, height: 20 });
    expect(centeredBox({ x: 0, y: 800 }, { width: 100, height: 20 }, page)).toEqual({ x: 0, y: 780, width: 100, height: 20 });
  });

  it("shrinks a box in proportion for a smaller page", () => {
    expect(fitBox({ x: 500, y: 700, width: 200, height: 50 }, { width: 100, height: 100 })).toEqual({ x: 0, y: 75, width: 100, height: 25 });
  });
});

describe("findFreePlace", () => {
  const paper = { width: 600, height: 800 };
  const size = { width: 100, height: 40 };

  it("starts in the middle and goes down past what is there", () => {
    const first = findFreePlace(size, paper, []);
    expect(first).toEqual({ x: 250, y: 380, ...size });
    const second = findFreePlace(size, paper, [first]);
    expect(second).toEqual({ x: 250, y: 428, ...size });
    expect(findFreePlace(size, paper, [second, first]).y).toBe(476);
    expect(findFreePlace(size, paper, [{ x: 0, y: 380, width: 200, height: 40 }])).toEqual(first);
  });

  it("stays on the page when there is no room", () => {
    const box = findFreePlace(size, paper, [{ x: 0, y: 0, ...paper }]);
    expect(box).toEqual({ x: 258, y: 388, ...size });
  });
});
