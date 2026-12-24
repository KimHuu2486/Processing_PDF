import type { Point } from "../shared/editor/boxMath";
import type { Quad } from "../shared/editor/pageLines";

/** What the page shows and what the file draws both come from here, so that they look the same. */

export type LineMark = "underline" | "strikeout";

/** The line that marks a piece of text, in the units of the quad. */
export function lineOfQuad([topLeft, topRight, bottomLeft, bottomRight]: Quad, kind: LineMark): { from: Point; to: Point; thickness: number } {
  const height = Math.hypot(topLeft.x - bottomLeft.x, topLeft.y - bottomLeft.y);
  // Below the baseline, or through the middle of small letters.
  const share = kind === "underline" ? 0.1 : 0.42;
  const between = (low: Point, high: Point): Point => ({ x: low.x + (high.x - low.x) * share, y: low.y + (high.y - low.y) * share });
  return { from: between(bottomLeft, topLeft), to: between(bottomRight, topRight), thickness: Math.max(0.5, height * 0.06) };
}

export interface Curve {
  readonly control: Point;
  readonly to: Point;
}

/** A stroke of a pen, rounded between the measured points: a start, quadratic curves and a last straight piece. */
export function smoothStroke(points: readonly Point[]): { start: Point; curves: readonly Curve[]; end: Point } {
  const curves = points.slice(1).map((point, index) => {
    const control = points[index];
    return { control, to: { x: (control.x + point.x) / 2, y: (control.y + point.y) / 2 } };
  });
  const [start, end] = [points[0], points[points.length - 1]];
  // Round ends turn a line of almost no length into a dot.
  return { start, curves, end: points.length === 1 ? { x: end.x + 0.01, y: end.y } : end };
}

/** Leaves out points that a straight line passes closer than `tolerance`. A hand draws hundreds of them. */
export function simplifyStroke(points: readonly Point[], tolerance: number): Point[] {
  if (points.length < 3) return [...points];
  const kept = new Set([0, points.length - 1]);
  const pending: [number, number][] = [[0, points.length - 1]];
  while (pending.length > 0) {
    const [first, last] = pending.pop()!;
    const [a, b] = [points[first], points[last]];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    let [furthest, distance] = [-1, tolerance];
    for (let index = first + 1; index < last; index += 1) {
      const point = points[index];
      const off = length === 0
        ? Math.hypot(point.x - a.x, point.y - a.y)
        : Math.abs((b.x - a.x) * (a.y - point.y) - (a.x - point.x) * (b.y - a.y)) / length;
      if (off > distance) [furthest, distance] = [index, off];
    }
    if (furthest < 0) continue;
    kept.add(furthest);
    pending.push([first, furthest], [furthest, last]);
  }
  return points.filter((_, index) => kept.has(index));
}

/** Side of the picture of a note, in points. */
export const NOTE_SIZE = 20;
/** In points from the top left of the picture. */
export const NOTE_OUTLINE: readonly Point[] = [[1, 1], [19, 1], [19, 15], [9, 15], [5, 19], [5, 15], [1, 15]].map(([x, y]) => ({ x, y }));
export const NOTE_LINES: readonly (readonly [Point, Point])[] = [5, 8, 11].map((y) => [{ x: 5, y }, { x: 15, y }]);
export const NOTE_INK = "#333333";
