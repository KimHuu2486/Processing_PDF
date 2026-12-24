import type { PDFPageProxy } from "pdfjs-dist";

import type { Box } from "../shared/editor/boxMath";

export interface LineColors {
  /** `#rrggbb` */
  readonly ink: string;
  readonly paper: string;
}

type Rgb = readonly [number, number, number];

const hexOf = (color: Rgb) => `#${color.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
const mean = (colors: readonly Rgb[]): Rgb =>
  [0, 1, 2].map((channel) => colors.reduce((sum, color) => sum + color[channel], 0) / colors.length) as unknown as Rgb;
/** Smaller differences between two colours are noise of the paper. */
const VISIBLE = 40;

/** The paper is what the edge of the picture shows most, the ink what differs most from it. */
export function colorsOf(pixels: Uint8ClampedArray, width: number, height: number): LineColors {
  const at = (x: number, y: number): Rgb => {
    const index = 4 * (y * width + x);
    return [pixels[index], pixels[index + 1], pixels[index + 2]];
  };
  const edges = new Map<number, Rgb[]>();
  const all: Rgb[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const color = at(x, y);
      all.push(color);
      if (x > 0 && y > 0 && x < width - 1 && y < height - 1) continue;
      const key = (color[0] >> 4) * 256 + (color[1] >> 4) * 16 + (color[2] >> 4);
      edges.set(key, [...(edges.get(key) ?? []), color]);
    }
  }
  if (all.length === 0) return { ink: "#000000", paper: "#ffffff" };
  const paper = mean([...edges.values()].reduce((most, colors) => (colors.length > most.length ? colors : most)));
  const distance = (color: Rgb) => Math.hypot(color[0] - paper[0], color[1] - paper[1], color[2] - paper[2]);
  const furthest = all.reduce((largest, color) => Math.max(largest, distance(color)), 0);
  if (furthest < VISIBLE) return { ink: mean([paper])[1] > 127 ? "#000000" : "#ffffff", paper: hexOf(paper) };
  return { ink: hexOf(mean(all.filter((color) => distance(color) >= 0.92 * furthest))), paper: hexOf(paper) };
}

const SCALE = 4;
const MAX_WIDTH = 2400;

/** Colours of the text and the paper in a part of a page, from a picture of it. */
export async function readLineColors(page: PDFPageProxy, box: Box): Promise<LineColors> {
  const scale = Math.min(SCALE, MAX_WIDTH / box.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(box.width * scale));
  canvas.height = Math.max(1, Math.round(box.height * scale));
  try {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return colorsOf(new Uint8ClampedArray(), 0, 0);
    const viewport = page.getViewport({ scale, offsetX: -box.x * scale, offsetY: -box.y * scale });
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    return colorsOf(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
