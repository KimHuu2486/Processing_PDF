import { degrees, PDFDocument, type PDFImage, rgb } from "@cantoo/pdf-lib";

import { describeError, JobError } from "../platform/errors";
import type { JobOutput, OperationContext } from "../platform/job";
import { coreMessage } from "../platform/messages";
import { savePdf } from "./document";
import {
  calculateContainedImageLayout,
  getImageTransform,
  stripJpegMetadata,
} from "./imageOrientation";
import { toPdfImage } from "./convertImage";
import type { ImagesToPdfInput } from "./imagesToPdfInput";
import type { ImageInput } from "./types";

const A4_PORTRAIT = { width: 595.28, height: 841.89 } as const;
const MARGIN = 24;

async function embedImage(
  document: PDFDocument,
  image: ImageInput,
): Promise<{ embedded: PDFImage; bytes: ArrayBuffer }> {
  try {
    const { blob, mimeType } = await toPdfImage(image);
    const bytes = await blob.arrayBuffer();
    const embedded =
      mimeType === "image/png"
        ? await document.embedPng(bytes)
        : await document.embedJpg(stripJpegMetadata(bytes));
    return { embedded, bytes };
  } catch (error) {
    // Such as a browser without the needed features, or without memory.
    if (error instanceof JobError) throw error;
    throw new JobError("unsupported-file", {
      message: coreMessage("core.input.image-unembeddable"),
      file: image.name,
      diagnostic: describeError(error),
    });
  }
}

function getA4PageSize(
  imageWidth: number,
  imageHeight: number,
  rotationClockwise: number,
): { width: number; height: number } {
  const swapsAxes = rotationClockwise === 90 || rotationClockwise === 270;
  const visualWidth = swapsAxes ? imageHeight : imageWidth;
  const visualHeight = swapsAxes ? imageWidth : imageHeight;
  return visualWidth > visualHeight
    ? { width: A4_PORTRAIT.height, height: A4_PORTRAIT.width }
    : A4_PORTRAIT;
}

function imageDrawingOrigin(layout: {
  x: number;
  y: number;
  width: number;
  height: number;
  rotationClockwise: number;
  mirrored: boolean;
}): { x: number; y: number; signedWidth: number; pdfAngle: number } {
  const pdfAngle = -layout.rotationClockwise;
  const radians = (pdfAngle * Math.PI) / 180;
  const signedWidth = layout.mirrored ? -layout.width : layout.width;
  const widthVector = {
    x: Math.cos(radians) * signedWidth,
    y: Math.sin(radians) * signedWidth,
  };
  const heightVector = {
    x: -Math.sin(radians) * layout.height,
    y: Math.cos(radians) * layout.height,
  };
  const xs = [0, widthVector.x, heightVector.x, widthVector.x + heightVector.x];
  const ys = [0, widthVector.y, heightVector.y, widthVector.y + heightVector.y];
  return {
    x: layout.x - Math.min(...xs),
    y: layout.y - Math.min(...ys),
    signedWidth,
    pdfAngle,
  };
}

/** One A4 page per image, on white, turned to suit the image. */
export async function imagesToPdf(
  { images, outputName }: ImagesToPdfInput,
  context: OperationContext,
): Promise<JobOutput> {
  const document = await PDFDocument.create();
  for (const [index, input] of images.entries()) {
    const { embedded: image, bytes } = await embedImage(document, input);
    const transform = getImageTransform(input, bytes);
    const pageSize = getA4PageSize(image.width, image.height, transform.rotationClockwise);
    const page = document.addPage([pageSize.width, pageSize.height]);
    page.drawRectangle({ x: 0, y: 0, ...pageSize, color: rgb(1, 1, 1) });
    const layout = calculateContainedImageLayout(
      image.width,
      image.height,
      pageSize.width,
      pageSize.height,
      MARGIN,
      transform,
    );
    const origin = imageDrawingOrigin(layout);
    page.drawImage(image, {
      x: origin.x,
      y: origin.y,
      width: origin.signedWidth,
      height: layout.height,
      rotate: degrees(origin.pdfAngle),
    });
    context.progress({
      phase: "processing",
      fraction: (index + 1) / images.length,
      message: coreMessage("core.job.adding-image", { current: index + 1, total: images.length }),
    });
  }
  return savePdf(document, outputName, context);
}
