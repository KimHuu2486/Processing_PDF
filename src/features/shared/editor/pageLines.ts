import type { PDFPageProxy } from "pdfjs-dist";

import type { Box, Point } from "./boxMath";

/** Four corners as the text reads: top left, top right, bottom left, bottom right. */
export type Quad = readonly [Point, Point, Point, Point];

interface Letter {
  readonly text: string;
  /** Distances from the start of the line, along its baseline. */
  readonly from: number;
  readonly to: number;
}

/** A line of text on a page, in points from the top left of the page as displayed. */
export interface PageLine {
  readonly text: string;
  readonly letters: readonly Letter[];
  /** Start of the baseline. */
  readonly origin: Point;
  /** The way the line reads, with a length of 1. */
  readonly direction: Point;
  readonly size: number;
}

/** A place between two letters. */
export interface Caret {
  readonly line: number;
  readonly letter: number;
}

/** Width of a text in any unit. `families` are CSS font families, best first. */
export type MeasureText = (text: string, families: string) => number;

/** Parts of a letter above and below its baseline, as shares of the text size. */
const [ASCENT, DESCENT] = [0.95, 0.25];
/** As shares of the text size. Wider gaps separate words, and even wider ones columns. */
const [WORD_GAP, COLUMN_GAP] = [0.15, 1.5];
const BASELINE_TOLERANCE = 0.4;

const clustersOf = (text: string) => text.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];

/** Without a layout engine every letter counts as equally wide. */
export function measureWithCanvas(): MeasureText {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return (text) => text.length;
  return (text, families) => {
    context.font = `100px ${families}`;
    return context.measureText(text).width;
  };
}

/** The lines of a page in the order in which the file stores them. Vertical writing is left out. */
export async function readPageLines(page: PDFPageProxy, measure: MeasureText = measureWithCanvas()): Promise<PageLine[]> {
  const viewport = page.getViewport({ scale: 1 });
  const view = viewport.transform as number[];
  const { items, styles } = await page.getTextContent({ includeMarkedContent: false });
  const lines: { letters: Letter[]; origin: Point; direction: Point; size: number }[] = [];
  for (const item of items) {
    if (!("str" in item) || !item.str || item.width <= 0) continue;
    const [a, b, c, d, e, f] = item.transform as number[];
    const [dx, dy] = [view[0] * a + view[2] * b, view[1] * a + view[3] * b];
    const start = { x: view[0] * e + view[2] * f + view[4], y: view[1] * e + view[3] * f + view[5] };
    // Points of the page and points on screen differ in files that set a unit of their own.
    const scale = Math.hypot(view[0], view[1]) || 1;
    const size = Math.hypot(c, d) * scale || Math.hypot(dx, dy);
    const length = Math.hypot(dx, dy) || 1;
    const direction = { x: dx / length, y: dy / length };
    const width = item.width * scale;
    if (start.x < -width || start.y < -size || start.x > viewport.width + width || start.y > viewport.height + size) continue;

    let line = lines.at(-1);
    let offset = 0;
    const isBlank = !item.str.trim();
    if (line) {
      const [x, y] = [start.x - line.origin.x, start.y - line.origin.y];
      offset = x * line.direction.x + y * line.direction.y;
      const rise = Math.abs(y * line.direction.x - x * line.direction.y);
      const gap = offset - (line.letters.at(-1)?.to ?? 0);
      const larger = Math.max(line.size, size);
      const isTurned = line.direction.x * direction.x + line.direction.y * direction.y < 0.999;
      if (isTurned || rise > BASELINE_TOLERANCE * larger || gap > COLUMN_GAP * larger || gap < -0.5 * larger) line = undefined;
      else if (gap > WORD_GAP * larger && !isBlank && line.letters.at(-1)?.text.trim()) {
        line.letters.push({ text: " ", from: offset - gap, to: offset });
      }
    }
    if (!line) {
      if (isBlank) continue;
      offset = 0;
      line = { letters: [], origin: start, direction, size };
      lines.push(line);
    }
    if (!isBlank) line.size = Math.max(line.size, size);

    const families = `"${item.fontName}", ${styles[item.fontName]?.fontFamily ?? "sans-serif"}`;
    const total = measure(item.str, families) || 1;
    let end = 0;
    let from = 0;
    for (const text of clustersOf(item.str)) {
      end += text.length;
      const to = end === item.str.length ? width : Math.min(width, (measure(item.str.slice(0, end), families) / total) * width);
      line.letters.push(
        item.dir === "rtl"
          ? { text, from: offset + width - to, to: offset + width - from }
          : { text, from: offset + from, to: offset + to },
      );
      from = to;
    }
  }
  return lines
    .map((line) => {
      const count = line.letters.reduce((end, { text }, index) => (text.trim() ? index + 1 : end), 0);
      const letters = line.letters.slice(0, count);
      return { ...line, letters, text: letters.map(({ text }) => text).join("").normalize("NFC") };
    })
    .filter(({ letters }) => letters.length > 0);
}

/** The corners of a part of a line. */
export function quadOf({ letters, origin, direction, size }: PageLine, start = 0, end = letters.length): Quad {
  const part = letters.slice(start, end);
  const [from, to] = [Math.min(...part.map((letter) => letter.from)), Math.max(...part.map((letter) => letter.to))];
  const at = (along: number, up: number): Point => ({
    x: origin.x + direction.x * along + direction.y * up,
    y: origin.y + direction.y * along - direction.x * up,
  });
  return [at(from, ASCENT * size), at(to, ASCENT * size), at(from, -DESCENT * size), at(to, -DESCENT * size)];
}

export function boundsOf(points: readonly Point[]): Box {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Position of a point along a line and its distance from the text. */
function locate(line: PageLine, { x, y }: Point) {
  const [dx, dy] = [x - line.origin.x, y - line.origin.y];
  const along = dx * line.direction.x + dy * line.direction.y;
  const up = dx * line.direction.y - dy * line.direction.x;
  const [from, to] = [Math.min(...line.letters.map((letter) => letter.from)), Math.max(...line.letters.map((letter) => letter.to))];
  const outside = (value: number, low: number, high: number) => Math.max(low - value, 0, value - high);
  return {
    along,
    distance: Math.hypot(outside(along, from, to), outside(up, -DESCENT * line.size, ASCENT * line.size)),
  };
}

/** The line at a point, or null if none is closer than `reach` points. */
export function lineAt(lines: readonly PageLine[], point: Point, reach = Infinity): number | null {
  let best: number | null = null;
  let shortest = reach;
  lines.forEach((line, index) => {
    const { distance } = locate(line, point);
    if (distance >= shortest) return;
    shortest = distance;
    best = index;
  });
  return best;
}

export function caretAt(lines: readonly PageLine[], point: Point): Caret | null {
  const line = lineAt(lines, point);
  if (line === null) return null;
  const { along } = locate(lines[line], point);
  // In text from right to left the letters come later the smaller their distance is.
  const { letters } = lines[line];
  const isReversed = letters.length > 1 && letters[0].from > letters[letters.length - 1].from;
  const letter = letters.filter(({ from, to }) => (isReversed ? along < (from + to) / 2 : along > (from + to) / 2)).length;
  return { line, letter };
}

/** One quad per line between two places, in either order. */
export function quadsBetween(lines: readonly PageLine[], a: Caret, b: Caret): Quad[] {
  const [first, last] = a.line < b.line || (a.line === b.line && a.letter <= b.letter) ? [a, b] : [b, a];
  const quads: Quad[] = [];
  for (let index = first.line; index <= last.line; index += 1) {
    const start = index === first.line ? first.letter : 0;
    const end = index === last.line ? last.letter : lines[index].letters.length;
    if (end > start) quads.push(quadOf(lines[index], start, end));
  }
  return quads;
}

/** The word at a point, or null if there is none. */
export function wordAt(lines: readonly PageLine[], point: Point, reach: number): Quad | null {
  const index = lineAt(lines, point, reach);
  if (index === null) return null;
  const { letters } = lines[index];
  const { along } = locate(lines[index], point);
  const hit = letters.findIndex(({ from, to }) => along >= from && along <= to);
  const isLetter = (at: number) => letters[at] !== undefined && letters[at].text.trim() !== "";
  if (!isLetter(hit)) return null;
  let [start, end] = [hit, hit + 1];
  while (isLetter(start - 1)) start -= 1;
  while (isLetter(end)) end += 1;
  return quadOf(lines[index], start, end);
}

/** Letters without case. Accents matter. */
const fold = (text: string) => text.normalize("NFKC").toLowerCase();

/** The places of a text, which may go on in the next line. One list of quads per place. */
export function findInLines(lines: readonly PageLine[], query: string): Quad[][] {
  const wanted = fold(query).trim().replace(/\s+/g, " ");
  if (!wanted) return [];
  let text = "";
  const places: Caret[] = [];
  const append = (part: string, place: Caret) => {
    if (part === " " && (text === "" || text.endsWith(" "))) return;
    text += part;
    for (let index = 0; index < part.length; index += 1) places.push(place);
  };
  lines.forEach(({ letters }, line) => {
    letters.forEach((letter, index) => append(letter.text.trim() ? fold(letter.text) : " ", { line, letter: index }));
    append(" ", { line, letter: letters.length - 1 });
  });
  const found: Quad[][] = [];
  for (let at = text.indexOf(wanted); at >= 0; at = text.indexOf(wanted, at + wanted.length)) {
    const last = places[at + wanted.length - 1];
    found.push(quadsBetween(lines, places[at], { ...last, letter: last.letter + 1 }));
  }
  return found;
}
