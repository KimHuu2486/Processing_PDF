/** Turns image formats that PDF cannot hold into those it can. Runs in a worker. */
import { createCanvas, encodeCanvas, MAX_CANVAS_SIDE, releaseCanvas } from "./render";
import type { ImageMimeType } from "./types";

const MAX_PIXELS = 50_000_000;
/** The source is lossy already; a PNG of it would be several times larger. */
const JPEG_QUALITY = 0.95;

interface WebpInfo {
  readonly animated: boolean;
  readonly alpha: boolean;
  readonly lossy: boolean;
}

/** Reads the chunks of a WebP file. */
export async function webpInfo(blob: Blob): Promise<WebpInfo> {
  const view = new DataView(await blob.arrayBuffer());
  let [animated, alpha, lossy] = [false, false, false];
  for (let at = 12; at + 8 <= view.byteLength; ) {
    const type = String.fromCharCode(...[0, 1, 2, 3].map((index) => view.getUint8(at + index)));
    if (type === "ANMF") animated = true;
    if (type === "ALPH") alpha = true;
    if (type === "VP8 ") lossy = true;
    const size = view.getUint32(at + 4, true);
    at += 8 + size + (size % 2);
  }
  return { animated, alpha, lossy };
}

export async function toPdfImage(
  { blob, mimeType }: { readonly blob: Blob; readonly mimeType: ImageMimeType },
): Promise<{ blob: Blob; mimeType: "image/jpeg" | "image/png" }> {
  if (mimeType === "image/jpeg" || mimeType === "image/png") return { blob, mimeType };
  const info = mimeType === "image/webp" ? await webpInfo(blob) : undefined;
  const type = info?.lossy && !info.alpha && !info.animated ? "image/jpeg" : "image/png";
  const bitmap = await createImageBitmap(new Blob([blob], { type: mimeType }));
  try {
    const { width, height } = bitmap;
    if (Math.max(width, height) > MAX_CANVAS_SIDE || width * height > MAX_PIXELS) {
      throw new Error(`Image of ${width} x ${height} pixels does not fit in a canvas`);
    }
    const { canvas, context } = createCanvas(width, height);
    try {
      context.drawImage(bitmap, 0, 0);
      const converted = await encodeCanvas(canvas, type, JPEG_QUALITY);
      if (!converted) throw new Error(`No ${type} encoder`);
      return { blob: converted, mimeType: type };
    } finally {
      releaseCanvas(canvas);
    }
  } finally {
    bitmap.close();
  }
}
