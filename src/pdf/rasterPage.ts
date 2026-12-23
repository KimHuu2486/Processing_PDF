import type { PDFDocument, PDFRef } from "@cantoo/pdf-lib";

import { PDFName } from "@cantoo/pdf-lib";

import { JobError } from "../platform/errors";
import type { DisplayedBox } from "./coveredText";
import { encodeCanvas, type PageSize, type PdfReader } from "./render";

export interface PageImage {
  readonly size: PageSize;
  readonly blob: Blob;
  /** Pixels per point. */
  readonly scale: number;
}

/** High enough that JPEG noise does not show around letters. */
const JPEG_QUALITY = 0.92;

/** Whole pixels that a box touches, and one more, because images are smoothed when they are scaled. */
export function coveredPixels({ x, y, width, height }: DisplayedBox, scale: number, canvas: { width: number; height: number }) {
  const left = Math.max(0, Math.floor(x * scale) - 1);
  const top = Math.max(0, Math.floor(y * scale) - 1);
  const right = Math.min(canvas.width, Math.ceil((x + width) * scale) + 1);
  const bottom = Math.min(canvas.height, Math.ceil((y + height) * scale) + 1);
  return { left, top, width: right - left, height: bottom - top };
}

/** Draws a page and paints over the boxes before anything is encoded. */
export async function renderCovered(reader: PdfReader, index: number, boxes: readonly DisplayedBox[], scale: number): Promise<PageImage> {
  const size = await reader.pageSize(index);
  return reader.render(index, { scale }, async (canvas, { scale: used }) => {
    const context = canvas.getContext("2d");
    if (!context) throw new JobError("out-of-memory", { diagnostic: "The page canvas has no context" });
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "#000000";
    for (const box of boxes) {
      const { left, top, width, height } = coveredPixels(box, used, canvas);
      context.fillRect(left, top, width, height);
    }
    // Text pages are smaller as PNG and photos are smaller as JPEG.
    const [png, jpeg] = [await encodeCanvas(canvas, "image/png"), await encodeCanvas(canvas, "image/jpeg", JPEG_QUALITY)];
    const blob = png && jpeg ? (png.size <= jpeg.size ? png : jpeg) : (png ?? jpeg);
    if (!blob) throw new JobError("internal", { diagnostic: "No image encoder" });
    return { size, blob, scale: used };
  });
}

/** Adds a page that holds the image and nothing else. */
export async function addImagePage(document: PDFDocument, { size, blob }: PageImage): Promise<PDFRef> {
  const bytes = await blob.arrayBuffer();
  const image = blob.type === "image/png" ? await document.embedPng(bytes) : await document.embedJpg(bytes);
  await image.embed();
  const { context } = document;
  const page = document.addPage([size.width, size.height]);
  const content = context.flateStream(`q ${size.width} 0 0 ${size.height} 0 0 cm /Page Do Q`);
  page.node.set(PDFName.of("Resources"), context.obj({ XObject: { Page: image.ref } }));
  page.node.set(PDFName.of("Contents"), context.register(content));
  return page.ref;
}
