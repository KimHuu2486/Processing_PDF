// Free of the PDF engine: the preview uses the same layout as the operation.
import { combineMatrices, type Matrix, transformBox } from "../../pdf/matrix";
import type { WatermarkInput } from "./operation";

const LINE_HEIGHT = 1.35;
/** Height of capital letters, the part of a line that looks centred. */
const CAP_HEIGHT = 0.7;
/** Keeps tiny marks from filling a page with drawing commands. */
const MAX_TILES = 2000;

interface Size {
  readonly width: number;
  readonly height: number;
}

/** Centred lines in a box at the origin. y is the baseline, upwards. */
export function layOutText(text: string, fontSize: number, widthOf: (line: string, size: number) => number) {
  const lines = text.trim().split(/\r?\n/);
  const widths = lines.map((line) => widthOf(line, fontSize));
  const width = Math.max(...widths);
  return {
    width,
    height: fontSize * (CAP_HEIGHT + LINE_HEIGHT * (lines.length - 1)),
    lines: lines.map((line, index) => ({
      text: line,
      x: (width - widths[index]) / 2,
      y: LINE_HEIGHT * fontSize * (lines.length - 1 - index),
    })),
  };
}

/** Where an image goes that covers a page, fits inside it or is stretched, centred. */
export function fitImage(page: Size, image: Size, fit: "cover" | "contain" | "stretch"): Size & { x: number; y: number } {
  let { width, height } = page;
  if (fit !== "stretch") {
    const ratios = [page.width / image.width, page.height / image.height];
    const ratio = fit === "cover" ? Math.max(...ratios) : Math.min(...ratios);
    [width, height] = [image.width * ratio, image.height * ratio];
  }
  return { width, height, x: (page.width - width) / 2, y: (page.height - height) / 2 };
}

/** Rotation around the origin. */
function turn(degrees: number): Matrix {
  const angle = (degrees * Math.PI) / 180;
  return [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0];
}

/** One matrix per mark, from a box at the origin to the page as displayed. */
export function layOutMarks(
  frame: Size,
  size: Size,
  { placement, rotation }: Pick<WatermarkInput, "placement" | "rotation">,
): Matrix[] {
  const centered: Matrix = combineMatrices([1, 0, 0, 1, -size.width / 2, -size.height / 2], turn(rotation));
  if (placement.kind === "single") {
    const outer = transformBox(centered, { x: 0, y: 0, ...size });
    const { position, margin } = placement;
    const x = position.endsWith("left")
      ? margin + outer.width / 2
      : position.endsWith("right") ? frame.width - margin - outer.width / 2 : frame.width / 2;
    const y = position.startsWith("top")
      ? frame.height - margin - outer.height / 2
      : position.startsWith("bottom") ? margin + outer.height / 2 : frame.height / 2;
    return [combineMatrices(centered, [1, 0, 0, 1, x, y])];
  }

  // A grid along the turned axes that covers the page from its centre.
  const reach = Math.hypot(frame.width, frame.height) / 2;
  let [stepX, stepY] = [size.width + placement.gap, size.height + placement.gap];
  const count = (step: number) => 2 * Math.ceil(reach / step) + 1;
  const excess = Math.sqrt((count(stepX) * count(stepY)) / MAX_TILES);
  if (excess > 1) [stepX, stepY] = [stepX * excess, stepY * excess];
  const page = { left: 0, bottom: 0, right: frame.width, top: frame.height };
  const matrices: Matrix[] = [];
  const [columns, rows] = [Math.ceil(reach / stepX), Math.ceil(reach / stepY)];
  for (let row = -rows; row <= rows; row += 1) {
    for (let column = -columns; column <= columns; column += 1) {
      const moved: Matrix = [1, 0, 0, 1, column * stepX - size.width / 2, row * stepY - size.height / 2];
      const matrix = combineMatrices(combineMatrices(moved, turn(rotation)), [1, 0, 0, 1, frame.width / 2, frame.height / 2]);
      const box = transformBox(matrix, { x: 0, y: 0, ...size });
      const isVisible =
        box.x < page.right && box.x + box.width > page.left && box.y < page.top && box.y + box.height > page.bottom;
      if (isVisible) matrices.push(matrix);
    }
  }
  return matrices;
}
