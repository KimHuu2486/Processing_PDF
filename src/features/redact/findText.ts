import type { PDFPageProxy } from "pdfjs-dist";

import type { Box } from "../shared/editor/boxMath";

/** Width of a text in any unit. `families` are CSS font families, best first. */
export type MeasureText = (text: string, families: string) => number;

/** Parts of a letter below and above its baseline, as shares of the text size. */
const [DESCENT, ASCENT] = [0.3, 1.05];
/** Room for what the estimate of a place inside a piece of text may be off, in the same unit. */
const SLACK = 0.25;
/** Shorter texts must have the same spaces as the page, or they would turn up inside other words. */
const LONG_ENOUGH = 6;

/** Letters without case or a way of storing accents. A letter and its accents stay together. */
const fold = (text: string) => text.normalize("NFKD").toLowerCase().normalize("NFKD");
const clustersOf = (text: string) => text.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];

interface Item {
  readonly str: string;
  readonly width: number;
  readonly height: number;
  readonly transform: number[];
  readonly fontName: string;
  readonly hasEOL: boolean;
}

/** One folded character and the letter it comes from. */
interface Place {
  readonly item: number;
  readonly start: number;
  readonly end: number;
}

/** Without a layout engine every letter counts as equally wide. */
export function measureWithCanvas(): MeasureText {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return (text) => text.length;
  return (text, families) => {
    context.font = `100px ${families}`;
    return context.measureText(text).width;
  };
}

/**
 * Where a page shows a text, in points from the top left of the page as displayed. Case does not
 * matter, accents do. Places inside a line are estimates that err towards covering more.
 */
export async function findText(page: PDFPageProxy, query: string, measure: MeasureText): Promise<Box[]> {
  const wanted = fold(query).replace(/\s+/g, "");
  if (!wanted) return [];
  const { items: all, styles } = await page.getTextContent({ includeMarkedContent: false });
  const items = all.filter((item) => "str" in item) as Item[];

  let text = "";
  const places: Place[] = [];
  /** Positions in `text` that follow a space. */
  const breaks = new Set<number>();
  items.forEach(({ str, hasEOL }, item) => {
    let start = 0;
    for (const cluster of clustersOf(str)) {
      const end = start + cluster.length;
      const folded = fold(cluster);
      if (/^\s*$/.test(folded)) breaks.add(text.length);
      else {
        text += folded;
        for (let index = 0; index < folded.length; index += 1) places.push({ item, start, end });
      }
      start = end;
    }
    if (hasEOL) breaks.add(text.length);
  });

  /** Where the query itself has spaces, as positions in `wanted`. */
  const spaces = new Set<number>();
  fold(query).trim().split(/\s+/).reduce((length, word) => {
    if (length > 0) spaces.add(length);
    return length + word.length;
  }, 0);

  const found: Box[] = [];
  for (let at = text.indexOf(wanted); at >= 0; at = text.indexOf(wanted, at + 1)) {
    const end = at + wanted.length;
    if (/^\p{M}/u.test(text.slice(end))) continue;
    const hasOtherSpaces = Array.from({ length: wanted.length - 1 }, (_, index) => index + 1)
      .some((offset) => breaks.has(at + offset) !== spaces.has(offset));
    if (hasOtherSpaces && wanted.length < LONG_ENOUGH) continue;
    found.push(...boxesOf(places.slice(at, end)));
  }
  return found;

  function boxesOf(matched: readonly Place[]): Box[] {
    const parts = new Map<number, { start: number; end: number }>();
    for (const { item, start, end } of matched) {
      const part = parts.get(item);
      parts.set(item, { start: Math.min(start, part?.start ?? start), end: Math.max(end, part?.end ?? end) });
    }
    const boxes: Box[] = [];
    for (const [index, { start, end }] of parts) {
      const box = boxOf(items[index], start, end);
      const last = boxes.at(-1);
      if (last && isSameLine(last, box)) boxes[boxes.length - 1] = union(last, box);
      else boxes.push(box);
    }
    return boxes;
  }

  function boxOf({ str, width, height, transform, fontName }: Item, start: number, end: number): Box {
    const [a, b, c, d, e, f] = transform;
    const [scaleX, scaleY] = [Math.hypot(a, b) || 1, Math.hypot(c, d) || 1];
    const families = `"${fontName}", ${styles[fontName]?.fontFamily ?? "sans-serif"}`;
    const total = measure(str, families) || 1;
    const before = start === 0 ? 0 : (measure(str.slice(0, start), families) / total) * width - SLACK * scaleY;
    const after = end === str.length ? width : (measure(str.slice(0, end), families) / total) * width + SLACK * scaleY;
    const corners = (
      width > 0
        ? [[before, -DESCENT], [before, ASCENT], [after, -DESCENT], [after, ASCENT]]
        // Text that runs down has a height instead. It is covered as a whole.
        : [[-scaleY, -height / scaleY], [scaleY, -height / scaleY], [-scaleY, 1], [scaleY, 1]]
    ).map(([along, up]) => {
      const x = e + (a / scaleX) * along + c * up;
      const y = f + (b / scaleX) * along + d * up;
      const view = page.getViewport({ scale: 1 }).transform as number[];
      return [view[0] * x + view[2] * y + view[4], view[1] * x + view[3] * y + view[5]];
    });
    const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
  }
}

/** True if two boxes lie side by side, or one above the other in turned text, with little between. */
function isSameLine(a: Box, b: Box): boolean {
  const shared = (from: number, length: number, otherFrom: number, otherLength: number) =>
    (Math.min(from + length, otherFrom + otherLength) - Math.max(from, otherFrom)) / Math.min(length, otherLength);
  const across = shared(a.x, a.width, b.x, b.width);
  const down = shared(a.y, a.height, b.y, b.height);
  const gap = (from: number, length: number, otherFrom: number, otherLength: number) =>
    Math.max(from, otherFrom) - Math.min(from + length, otherFrom + otherLength);
  const size = Math.min(a.width, a.height, b.width, b.height);
  return (down > 0.6 && gap(a.x, a.width, b.x, b.width) < 2 * size) || (across > 0.6 && a.height > a.width && gap(a.y, a.height, b.y, b.height) < 2 * size);
}

function union(a: Box, b: Box): Box {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}
