import { detectImageMimeType } from "../../pdf/imageFormat";
import type { Box, Point } from "../shared/editor/boxMath";
import latinFont from "./fonts/dancing-script-latin-600-normal.woff2?url";
import vietnameseFont from "./fonts/dancing-script-vietnamese-600-normal.woff2?url";

/** A picture of a signature, a PNG cut to what is visible. */
export interface Ink {
  readonly blob: Blob;
  /** In pixels. */
  readonly width: number;
  readonly height: number;
}

export const INK_COLORS = { black: "#111111", blue: "#1a3fa0" } as const;
export type InkColor = keyof typeof INK_COLORS;

export const SIGNATURE_FAMILY = "PDF Tools Signature";
/** Longest side of a stored picture, in pixels. Sharp in print at 10 cm, and small enough to keep. */
const LONGEST_SIDE = 1200;
const PEN_WIDTH = 2.6;
const CHANNELS = 4;

let loading: Promise<void> | null = null;

/** The font of typed signatures. A failure is tried again at the next call. */
export function loadSignatureFont(): Promise<void> {
  loading ??= Promise.all([
    new FontFace(SIGNATURE_FAMILY, `url("${latinFont}")`, { unicodeRange: "U+0000-00FF, U+0131, U+0152-0153, U+2000-206F" }).load(),
    new FontFace(SIGNATURE_FAMILY, `url("${vietnameseFont}")`, {
      unicodeRange: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9",
    }).load(),
  ])
    .then((fonts) => fonts.forEach((font) => document.fonts.add(font)))
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** SVG path of one stroke of a pen, rounded between the measured points. */
export function strokePath(points: readonly Point[]): string {
  const [first, ...rest] = points;
  // Browsers draw nothing for a line without length.
  if (rest.length === 0) return `M${first.x} ${first.y}L${first.x + 0.01} ${first.y}`;
  const curves = rest.map((point, index) => {
    const from = points[index];
    const end = middle(from, point);
    return `Q${from.x} ${from.y} ${end.x} ${end.y}`;
  });
  const last = rest[rest.length - 1];
  return `M${first.x} ${first.y}${curves.join("")}L${last.x} ${last.y}`;
}

/** The smallest box around the visible pixels, or null if there are none. */
export function inkBounds(pixels: Uint8ClampedArray, width: number, height: number): Box | null {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * CHANNELS + 3] < 16) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** Of the brightness of the paper: brighter is paper, darker is ink, and soft edges lie between. */
const PAPER_FROM = 0.85;
const INK_UP_TO = 0.5;

/** Makes the paper of a photo or scan transparent. The paper is what most of the picture shows. */
export function removePaper(pixels: Uint8ClampedArray): void {
  const counts = new Uint32Array(256);
  const count = pixels.length / CHANNELS;
  const brightness = (at: number) => Math.round(0.299 * pixels[at] + 0.587 * pixels[at + 1] + 0.114 * pixels[at + 2]);
  for (let at = 0; at < pixels.length; at += CHANNELS) counts[brightness(at)] += 1;
  let paper = 0;
  for (let seen = 0; paper < 255; paper += 1) {
    seen += counts[paper];
    if (seen > count / 2) break;
  }
  const [low, high] = [paper * INK_UP_TO, paper * PAPER_FROM];
  for (let at = 0; at < pixels.length; at += CHANNELS) {
    const share = Math.max(0, Math.min(1, (high - brightness(at)) / Math.max(1, high - low)));
    pixels[at + 3] = Math.round(pixels[at + 3] * share);
  }
}

function createCanvas(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No canvas");
  return context;
}

/** Null when nothing is visible. */
async function cutToInk(context: CanvasRenderingContext2D): Promise<Ink | null> {
  const { width, height } = context.canvas;
  const bounds = inkBounds(context.getImageData(0, 0, width, height).data, width, height);
  if (!bounds) return null;
  const target = createCanvas(bounds.width, bounds.height);
  target.drawImage(context.canvas, -bounds.x, -bounds.y);
  const blob = await new Promise<Blob | null>((resolve) => target.canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("No picture");
  return { blob, width: bounds.width, height: bounds.height };
}

/** Strokes in the pixels of the drawing area. */
export function renderStrokes(strokes: readonly (readonly Point[])[], color: InkColor): Promise<Ink | null> {
  const points = strokes.flat();
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  const [left, top] = [Math.min(...xs) - PEN_WIDTH, Math.min(...ys) - PEN_WIDTH];
  const [width, height] = [Math.max(...xs) + PEN_WIDTH - left, Math.max(...ys) + PEN_WIDTH - top];
  const scale = Math.min(4, LONGEST_SIDE / Math.max(width, height));
  const context = createCanvas(width * scale, height * scale);
  context.scale(scale, scale);
  context.translate(-left, -top);
  context.strokeStyle = INK_COLORS[color];
  context.lineWidth = PEN_WIDTH;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const stroke of strokes) context.stroke(new Path2D(strokePath(stroke)));
  return cutToInk(context);
}

export async function renderTyped(text: string, color: InkColor): Promise<Ink | null> {
  await loadSignatureFont();
  const written = text.trim().normalize("NFC");
  const font = (size: number) => `600 ${size}px "${SIGNATURE_FAMILY}", cursive`;
  const ruler = createCanvas(1, 1);
  ruler.font = font(100);
  // Room for the swings of the first and last letter.
  const width = ruler.measureText(written).width / 100 + 1;
  const size = Math.min(200, LONGEST_SIDE / width);
  const context = createCanvas(width * size, size * 2.2);
  context.font = font(size);
  context.fillStyle = INK_COLORS[color];
  context.fillText(written, size / 2, size * 1.4);
  return cutToInk(context);
}

/** From a JPG or PNG. Null when no ink is left after the paper was removed. */
export async function renderPicture(file: File, removesPaper: boolean): Promise<Ink | null> {
  const type = await detectImageMimeType(file);
  const image = await createImageBitmap(new Blob([file], { type }), { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height));
    const context = createCanvas(image.width * scale, image.height * scale);
    const { width, height } = context.canvas;
    context.drawImage(image, 0, 0, width, height);
    if (removesPaper) {
      const data = context.getImageData(0, 0, width, height);
      removePaper(data.data);
      context.putImageData(data, 0, 0);
    }
    return await cutToInk(context);
  } finally {
    image.close();
  }
}
