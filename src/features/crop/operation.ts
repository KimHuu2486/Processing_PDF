import type { CropMargins } from "../../pdf/types";
import { invalidInput, validateCropMargins } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type CropMessages = typeof import("./messages.vi").default;
export const message = messagesOf<CropMessages>();

export interface CropInput {
  readonly file: InputFile;
  /** Zero-based pages that receive the same crop. */
  readonly pageIndices: readonly number[];
  readonly crop: CropMargins;
  readonly outputName: string;
}

export const cropOperation = operationRef<CropInput>("crop", ({ pageIndices, crop }) => {
  if (pageIndices.length === 0) throw invalidInput();
  validateCropMargins(crop);
});
