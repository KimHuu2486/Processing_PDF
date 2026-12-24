import { describe, expect, it } from "vitest";

import { areaQuad, changesOf, hiddenIds, isRedrawn, kindOf, type Mark, markOf, placeQuads, placeStrokes, shapeOfMark } from "./marks";
import type { AnnotationShape, ReportedAnnotation } from "./operation";

const reported = (id: string, shape: AnnotationShape | null, extra: Partial<ReportedAnnotation> = {}): ReportedAnnotation => ({
  id, canvasId: `${id.split(":")[1]}R`, pageIndex: 0, x: 10, y: 20, width: 100, height: 20, type: "Highlight", shape,
  contents: "", author: "", replies: [], hasLook: true, canComment: true, isLocked: false, ...extra,
});
const highlight: AnnotationShape = { kind: "highlight", quads: [areaQuad({ x: 10, y: 20, width: 100, height: 20 })], color: [1, 1, 0], opacity: 0.5 };
const ink: AnnotationShape = { kind: "ink", strokes: [[{ x: 10, y: 50 }, { x: 90, y: 50 }]], color: [0, 0, 1], thickness: 3, opacity: 1 };
const note: AnnotationShape = { kind: "note", at: { x: 5, y: 6 }, color: [1, 0, 0] };

describe("marks", () => {
  it.each([highlight, ink, note])("keep the geometry of a $kind of the file", (shape) => {
    const mark = markOf(reported("0:1", shape));
    expect(isRedrawn(mark)).toBe(false);
    const again = JSON.parse(JSON.stringify(shapeOfMark(mark)), (_, value) => (typeof value === "number" ? Math.round(value * 1e6) / 1e6 : value));
    expect(again).toEqual(shape);
  });

  it("follow their box", () => {
    const mark = markOf(reported("0:1", highlight));
    const moved = shapeOfMark({ ...mark, box: { x: 50, y: 60, width: 200, height: 40 } });
    expect(moved).toMatchObject({ quads: [areaQuad({ x: 50, y: 60, width: 200, height: 40 })] });
  });

  it("give a level line a box that can be grabbed", () => {
    expect(placeStrokes([[{ x: 10, y: 50 }, { x: 90, y: 50 }]]).box).toEqual({ x: 5, y: 45, width: 90, height: 10 });
  });

  it("name kinds that this tool does not draw", () => {
    expect(kindOf(markOf(reported("0:1", null, { type: "Circle" })))).toBe("shape");
    expect(kindOf(markOf(reported("0:1", null, { type: "Caret" })))).toBe("other");
  });
});

describe("changesOf", () => {
  const existing = [reported("0:1", highlight), reported("0:2", ink), reported("0:3", note), reported("0:4", null, { type: "Square" })];
  const [first, second, third, fourth] = existing.map(markOf);

  it("is empty when nothing changed", () => {
    expect(changesOf([first, second, third, fourth], existing)).toEqual({ added: [], changed: [], removed: [] });
  });

  it("sends only what differs", () => {
    const added: Mark = { ...first, id: "n", source: null, ...placeQuads([areaQuad({ x: 0, y: 0, width: 10, height: 10 })]), contents: "mới" } as Mark;
    const changes = changesOf([{ ...first, color: "#0000ff" }, { ...second, contents: "xem" }, { ...fourth, contents: "hình" }, added], existing);
    expect(changes.added).toMatchObject([{ pageIndex: 0, contents: "mới", shape: { kind: "highlight" } }]);
    expect(changes.changed).toEqual([
      { id: "0:1", shape: expect.objectContaining({ color: [0, 0, 1] }) }, { id: "0:2", contents: "xem" }, { id: "0:4", contents: "hình" },
    ]);
    expect(changes.removed).toEqual(["0:3"]);
  });

  it("hides on the page what is drawn anew or removed", () => {
    expect(hiddenIds([first, { ...second, thickness: 9 }, third], existing, 0)).toBe("2R 3R 4R");
    expect(hiddenIds([], existing, 1)).toBe("");
  });
});
