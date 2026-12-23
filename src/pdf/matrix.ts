// Free of the PDF engine, so that previews can use the same maths as the operations.
import type { PdfBox } from "./geometry";

/** PDF order: x' = a x + c y + e, y' = b x + d y + f. */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

export function applyMatrix([a, b, c, d, e, f]: Matrix, x: number, y: number): { x: number; y: number } {
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

/** The matrix that applies `first` and then `second`. */
export function combineMatrices(first: Matrix, second: Matrix): Matrix {
  const [a, b, c, d, e, f] = first;
  const origin = applyMatrix(second, e, f);
  return [
    second[0] * a + second[2] * b,
    second[1] * a + second[3] * b,
    second[0] * c + second[2] * d,
    second[1] * c + second[3] * d,
    origin.x,
    origin.y,
  ];
}

/** The upright box around a transformed box. */
export function transformBox(matrix: Matrix, { x, y, width, height }: PdfBox): PdfBox {
  const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([px, py]) =>
    applyMatrix(matrix, px, py));
  const left = Math.min(...corners.map((corner) => corner.x));
  const bottom = Math.min(...corners.map((corner) => corner.y));
  return {
    x: left,
    y: bottom,
    width: Math.max(...corners.map((corner) => corner.x)) - left,
    height: Math.max(...corners.map((corner) => corner.y)) - bottom,
  };
}
