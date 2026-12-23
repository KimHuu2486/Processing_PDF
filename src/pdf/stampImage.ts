import type { PDFDocument, PDFImage } from "@cantoo/pdf-lib";

import { describeError, isAbortError, JobError } from "../platform/errors";
import type { InputFile } from "../platform/job";
import { coreMessage } from "../platform/messages";
import { detectImageMimeType } from "./imageFormat";
import { getImageTransform, stripJpegMetadata } from "./imageOrientation";
import { combineMatrices, type Matrix } from "./pageFrame";

export interface StampImage {
  readonly image: PDFImage;
  /** Size as displayed, after the orientation stored by a camera. */
  readonly width: number;
  readonly height: number;
  /** From the unit square of the image to an upright box of the given size. */
  placement(width: number, height: number): Matrix;
}

/** Embeds a JPG or PNG once. Errors name the file. */
export async function embedStampImage(document: PDFDocument, file: InputFile): Promise<StampImage> {
  try {
    const mimeType = await detectImageMimeType(file.blob);
    const bytes = await file.blob.arrayBuffer();
    const image = mimeType === "image/png" ? await document.embedPng(bytes) : await document.embedJpg(stripJpegMetadata(bytes));
    const { rotationClockwise, mirrored } = getImageTransform({ ...file, mimeType, rotation: 0 }, bytes);
    const sideways = rotationClockwise % 180 !== 0;
    const mirror: Matrix = mirrored ? [-1, 0, 0, 1, 1, 0] : [1, 0, 0, 1, 0, 0];
    const quarter = rotationClockwise / 90;
    // Clockwise turns of the unit square, moved back into it.
    const turns: readonly Matrix[] = [[1, 0, 0, 1, 0, 0], [0, -1, 1, 0, 0, 1], [-1, 0, 0, -1, 1, 1], [0, 1, -1, 0, 1, 0]];
    const upright = combineMatrices(mirror, turns[quarter]);
    return {
      image,
      width: sideways ? image.height : image.width,
      height: sideways ? image.width : image.height,
      placement: (width, height) => combineMatrices(upright, [width, 0, 0, height, 0, 0]),
    };
  } catch (error) {
    if (isAbortError(error)) throw error;
    const known = error instanceof JobError ? error.info : undefined;
    throw new JobError("unsupported-file", {
      message: known?.message ?? coreMessage("core.input.image-unembeddable"),
      file: file.name,
      diagnostic: known?.diagnostic ?? describeError(error),
    });
  }
}
