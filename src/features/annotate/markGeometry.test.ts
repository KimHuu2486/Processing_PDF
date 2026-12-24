import { describe, expect, it } from "vitest";

import { lineOfQuad, simplifyStroke, smoothStroke } from "./markGeometry";

describe("lineOfQuad", () => {
  it("runs along the text, also when the text is turned", () => {
    const { from, to } = lineOfQuad([{ x: 0, y: 100 }, { x: 0, y: 0 }, { x: 10, y: 100 }, { x: 10, y: 0 }], "underline");
    expect(from).toEqual({ x: 9, y: 100 });
    expect(to).toEqual({ x: 9, y: 0 });
  });
});

describe("strokes", () => {
  it("drops points on a straight line and keeps corners", () => {
    const line = Array.from({ length: 50 }, (_, index) => ({ x: index, y: 0 }));
    expect(simplifyStroke(line, 0.2)).toEqual([{ x: 0, y: 0 }, { x: 49, y: 0 }]);
    expect(simplifyStroke([...line, { x: 49, y: 30 }], 0.2)).toEqual([{ x: 0, y: 0 }, { x: 49, y: 0 }, { x: 49, y: 30 }]);
    // A closed loop ends where it starts.
    expect(simplifyStroke([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 0 }], 0.2)).toHaveLength(4);
  });

  it("turns a press into a dot", () => {
    const { start, curves, end } = smoothStroke([{ x: 5, y: 5 }]);
    expect(curves).toEqual([]);
    expect(end.x).toBeGreaterThan(start.x);
  });
});
