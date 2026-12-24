import type { Point } from "../shared/editor/boxMath";

/** The tip of an arrow as a triangle, and where its shaft ends so that it does not stick out of the tip. */
export function arrowOf(from: Point, to: Point, thickness: number): { shaftEnd: Point; head: readonly [Point, Point, Point] } {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const [dx, dy] = [(to.x - from.x) / length, (to.y - from.y) / length];
  const size = Math.min(length, 5 + 3 * thickness);
  const base = { x: to.x - dx * size, y: to.y - dy * size };
  const half = size * 0.45;
  return {
    shaftEnd: { x: to.x - dx * size * 0.9, y: to.y - dy * size * 0.9 },
    head: [to, { x: base.x - dy * half, y: base.y + dx * half }, { x: base.x + dy * half, y: base.y - dx * half }],
  };
}
