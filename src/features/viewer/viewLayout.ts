// Where pages are on the screen and which of them are drawn. No DOM, no PDF engine.

export interface Size {
  readonly width: number;
  readonly height: number;
}
export interface Box extends Size {
  readonly left: number;
  readonly top: number;
}
export interface Region extends Size {
  readonly x: number;
  readonly y: number;
}
/** The pages from top to bottom, in screen pixels. */
export interface DocumentLayout extends Size {
  readonly boxes: readonly Box[];
}
/** A spot of the document that keeps its place while sizes change. */
export interface Anchor {
  readonly page: number;
  /** Share of the width and height of the page. */
  readonly x: number;
  readonly y: number;
}
/** `start` is the zoom of a file that was just opened. */
export type FitMode = "start" | "width" | "page";

/** Screen pixels per point at 100%. */
export const CSS_UNITS = 96 / 72;
export const PAGE_GAP = 16;
const MIN_SCALE = 0.1;
const MAX_SCALE = 5;
const MAX_START_SCALE = 1.25;
/** Firefox stops laying out elements near 17.9 million pixels. */
const MAX_HEIGHT = 15_000_000;
const ZOOM_STEPS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const turned = ({ width, height }: Size, rotation: number): Size =>
  rotation % 180 === 0 ? { width, height } : { width: height, height: width };

export function layoutPages(
  sizes: readonly Size[],
  { scale, rotation, viewportWidth }: { scale: number; rotation: number; viewportWidth: number },
): DocumentLayout {
  const pages = sizes.map((size) => {
    const { width, height } = turned(size, rotation);
    return { width: Math.round(width * scale * CSS_UNITS), height: Math.round(height * scale * CSS_UNITS) };
  });
  const widest = pages.reduce((max, { width }) => Math.max(max, width), 0);
  const total = Math.max(viewportWidth, widest + 2 * PAGE_GAP);
  let top = PAGE_GAP;
  const boxes = pages.map((page) => {
    const box = { left: (total - page.width) / 2, top, ...page };
    top += page.height + PAGE_GAP;
    return box;
  });
  return { boxes, width: total, height: top };
}

/** The first page that ends below `y`. */
function firstBelow({ boxes }: DocumentLayout, y: number): number {
  let low = 0;
  let high = boxes.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (boxes[middle].top + boxes[middle].height > y) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** First and last page within `margin` of the window. */
export function visiblePages(layout: DocumentLayout, top: number, height: number, margin: number): [number, number] {
  const { boxes } = layout;
  if (boxes.length === 0) return [0, -1];
  const first = firstBelow(layout, top - margin);
  let last = first;
  while (last + 1 < boxes.length && boxes[last + 1].top < top + height + margin) last++;
  return [first, last];
}

/** The page that fills most of the window. */
export function currentPage(layout: DocumentLayout, top: number, height: number): number {
  const [first, last] = visiblePages(layout, top, height, 0);
  let best = first;
  let most = 0;
  for (let page = first; page <= last; page++) {
    const box = layout.boxes[page];
    const shown = Math.min(box.top + box.height, top + height) - Math.max(box.top, top);
    if (shown > most) {
      best = page;
      most = shown;
    }
  }
  return best;
}

export function anchorAt(layout: DocumentLayout, x: number, y: number): Anchor {
  const page = firstBelow(layout, y);
  const box = layout.boxes[page];
  return { page, x: (x - box.left) / box.width, y: (y - box.top) / box.height };
}

export function pointOf({ boxes }: DocumentLayout, { page, x, y }: Anchor): { x: number; y: number } {
  const box = boxes[page];
  return { x: box.left + x * box.width, y: box.top + y * box.height };
}

export function fitScale(mode: FitMode, page: Size, rotation: number, view: Size): number {
  const { width, height } = turned(page, rotation);
  const byWidth = Math.max(1, view.width - 2 * PAGE_GAP) / (width * CSS_UNITS);
  if (mode === "start") return Math.min(MAX_START_SCALE, byWidth);
  if (mode === "width") return byWidth;
  return Math.min(byWidth, Math.max(1, view.height - 2 * PAGE_GAP) / (height * CSS_UNITS));
}

/** The next round zoom value. A scale within half a percent of a step counts as that step. */
export function nextZoom(scale: number, direction: 1 | -1): number {
  const steps = direction === 1 ? ZOOM_STEPS : [...ZOOM_STEPS].reverse();
  return steps.find((step) => (step - scale) * direction > 0.005) ?? steps[steps.length - 1];
}

export function limitScale(scale: number, sizes: readonly Size[]): number {
  const longest = sizes.reduce((sum, { width, height }) => sum + Math.max(width, height), 0) * CSS_UNITS;
  return clamp(scale, MIN_SCALE, Math.min(MAX_SCALE, MAX_HEIGHT / Math.max(1, longest)));
}

/** Canvas pixels per screen pixel, lowered when the canvas would exceed `maxPixels`. */
export const drawRatio = ({ width, height }: Size, devicePixelRatio: number, maxPixels: number): number =>
  Math.min(devicePixelRatio, Math.sqrt(maxPixels / Math.max(1, width * height)));

/** The part of a page in the window, relative to the page. Null when the page is elsewhere. */
export function detailRegion(page: Box, view: Box, margin: number): Region | null {
  const x = Math.max(0, view.left - margin - page.left);
  const y = Math.max(0, view.top - margin - page.top);
  const right = Math.min(page.width, view.left + view.width + margin - page.left);
  const bottom = Math.min(page.height, view.top + view.height + margin - page.top);
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null;
}
