/**
 * Canvas APIs of a worker, for tests that render in Node. Import this before
 * any module that uses pdf.js: the setup file leaves an empty DOMMatrix behind.
 */
import { type Canvas, createCanvas, DOMMatrix, ImageData, loadImage, Path2D } from "@napi-rs/canvas";

/** Every canvas made through OffscreenCanvas, to prove that they are released. */
export const canvases: Canvas[] = [];

export function livePixels(): number {
  // This library turns a size of 0 into 350 x 150.
  const released = ({ width, height }: Canvas) => width === 350 && height === 150;
  return canvases.reduce((sum, canvas) => sum + (released(canvas) ? 0 : canvas.width * canvas.height), 0);
}

function OffscreenCanvasShim(width: number, height: number) {
  const canvas = createCanvas(width, height);
  canvases.push(canvas);
  return Object.assign(canvas, {
    async convertToBlob({ type = "image/png", quality = 0.92 }: ImageEncodeOptions = {}) {
      const bytes =
        type === "image/png"
          ? canvas.toBuffer("image/png")
          : canvas.toBuffer(type as "image/jpeg", Math.round(quality * 100));
      return new Blob([new Uint8Array(bytes)], { type });
    },
  });
}

async function createImageBitmapShim(source: Blob) {
  const image = await loadImage(Buffer.from(await source.arrayBuffer()));
  return Object.assign(image, { close() {} });
}

for (const [name, value] of Object.entries({
  DOMMatrix,
  ImageData,
  Path2D,
  OffscreenCanvas: OffscreenCanvasShim,
  createImageBitmap: createImageBitmapShim,
})) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
