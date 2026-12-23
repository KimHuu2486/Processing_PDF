import type { Region } from "./operation";

/** Side of the squares in which changes are gathered, in pixels. */
const CELL = 8;

export interface PixelDifference {
  readonly changedPixels: number;
  /** Boxes around neighbouring changes, in pixels, from top to bottom. */
  readonly regions: readonly Region[];
}

/**
 * Compares two images of one size and paints the result into `after`: its own
 * content in light gray and every differing pixel in red.
 */
export function comparePixels(before: ImageData, after: ImageData, tolerance: number): PixelDifference {
  const { width, height } = after;
  const columns = Math.ceil(width / CELL);
  const cells = new Uint8Array(columns * Math.ceil(height / CELL));
  const [a, b] = [before.data, after.data];
  let changedPixels = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = 4 * (y * width + x);
      const differs =
        Math.abs(a[at] - b[at]) > tolerance ||
        Math.abs(a[at + 1] - b[at + 1]) > tolerance ||
        Math.abs(a[at + 2] - b[at + 2]) > tolerance;
      if (differs) {
        changedPixels += 1;
        cells[Math.floor(y / CELL) * columns + Math.floor(x / CELL)] = 1;
        b.set([214, 32, 32], at);
      } else {
        const gray = 0.3 * b[at] + 0.59 * b[at + 1] + 0.11 * b[at + 2];
        b.fill(255 - (255 - gray) * 0.4, at, at + 3);
      }
    }
  }

  const regions: Region[] = [];
  for (let first = 0; first < cells.length; first += 1) {
    if (cells[first] !== 1) continue;
    let [left, top, right, bottom] = [Infinity, Infinity, 0, 0];
    const pending = [first];
    cells[first] = 2;
    for (let cell = pending.pop(); cell !== undefined; cell = pending.pop()) {
      const [column, row] = [cell % columns, Math.floor(cell / columns)];
      left = Math.min(left, column);
      right = Math.max(right, column + 1);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row + 1);
      // One empty cell between two changes, such as letters, does not separate them.
      for (let nextRow = row - 2; nextRow <= row + 2; nextRow += 1) {
        for (let nextColumn = Math.max(0, column - 2); nextColumn <= Math.min(columns - 1, column + 2); nextColumn += 1) {
          const next = nextRow * columns + nextColumn;
          if (cells[next] !== 1) continue;
          cells[next] = 2;
          pending.push(next);
        }
      }
    }
    regions.push({
      x: left * CELL,
      y: top * CELL,
      width: Math.min(width, right * CELL) - left * CELL,
      height: Math.min(height, bottom * CELL) - top * CELL,
    });
  }
  return { changedPixels, regions };
}
