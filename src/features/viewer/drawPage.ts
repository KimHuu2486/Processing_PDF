import type { PDFPageProxy } from "pdfjs-dist";

import { drawRatio, type Region, type Size } from "./viewLayout";

/** 16 MB of memory for each page near the window. */
export const MAX_PAGE_PIXELS = 4_000_000;
/** One screen of a page that is too large to be drawn sharply as a whole. */
export const MAX_DETAIL_PIXELS = 8_000_000;

export interface Drawing {
  readonly canvas: Promise<HTMLCanvasElement>;
  cancel(): void;
}

/** Frees the memory now. Safari keeps it until the garbage collection otherwise. */
export function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

export interface DrawOptions {
  /** Size of the whole page on the screen. */
  size: Size;
  rotation: number;
  /** The part to draw, by default everything. */
  region?: Region;
  maxPixels: number;
}

export function drawPage(page: PDFPageProxy, { size, rotation, region, maxPixels }: DrawOptions): Drawing {
  const canvas = window.document.createElement("canvas");
  const turned = page.rotate + rotation;
  const { width } = page.getViewport({ scale: 1, rotation: turned });
  const viewport = page.getViewport({ scale: size.width / width, rotation: turned });
  const area = region ?? { x: 0, y: 0, ...size };
  const ratio = drawRatio(area, window.devicePixelRatio || 1, maxPixels);
  canvas.width = Math.max(1, Math.round(area.width * ratio));
  canvas.height = Math.max(1, Math.round(area.height * ratio));
  const task = page.render({
    canvas,
    viewport,
    transform: [ratio, 0, 0, ratio, -area.x * ratio, -area.y * ratio],
  });
  return {
    canvas: task.promise.then(
      () => canvas,
      (error: unknown) => {
        releaseCanvas(canvas);
        throw error;
      },
    ),
    cancel: () => task.cancel(),
  };
}
