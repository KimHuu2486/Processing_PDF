import { JobError } from "../platform/errors";
import type { ImageInput } from "./types";
import { invalidInput, isPageRotation } from "./validation";

export interface ImagesToPdfInput {
  /** In output order. */
  readonly images: readonly ImageInput[];
  readonly outputName: string;
}

const MIME_TYPES: ReadonlySet<string> = new Set(["image/jpeg", "image/png", "image/webp", "image/bmp"]);

/** Free of PDF engines, so tools can check their input before starting a job. */
export function validateImagesToPdfInput({ images }: ImagesToPdfInput): void {
  if (images.length === 0) throw invalidInput();
  for (const { mimeType, rotation, exifOrientation, name } of images) {
    const validOrientation =
      exifOrientation === undefined ||
      (Number.isInteger(exifOrientation) && exifOrientation >= 1 && exifOrientation <= 8);
    if (!MIME_TYPES.has(mimeType) || !isPageRotation(rotation) || !validOrientation) {
      throw new JobError("unsupported-file", { file: name });
    }
  }
}
