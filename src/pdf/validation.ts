import { JobError } from "../platform/errors";
import { coreMessage, type Message } from "../platform/messages";
import type { CropMargins, PageRange, PageRotation } from "./types";

export const LARGE_FILE_BYTES = 50 * 1024 * 1024;
export const LARGE_PAGE_COUNT = 200;
export const MIN_CROP_SIZE_POINTS = 36;

const ROTATIONS: ReadonlySet<number> = new Set<PageRotation>([0, 90, 180, 270]);

export function invalidInput(message?: Message): JobError {
  return new JobError("invalid-input", { message });
}

export function isPageRotation(value: number): value is PageRotation {
  return ROTATIONS.has(value);
}

export function validatePageRange(range: PageRange, pageCount: number): PageRange {
  if (!Number.isInteger(range.start)) throw invalidInput(coreMessage("core.error.range-start-integer"));
  if (!Number.isInteger(range.end)) throw invalidInput(coreMessage("core.error.range-end-integer"));
  if (range.start < 1 || range.end < range.start || range.end > pageCount) {
    throw invalidInput(coreMessage("core.error.page-range", { count: pageCount }));
  }
  return { start: range.start, end: range.end };
}

/** Checks zero-based page indices against the document. */
export function validatePageIndices(indices: Iterable<number>, pageCount: number): void {
  for (const index of indices) {
    if (!Number.isInteger(index) || index < 0 || index >= pageCount) {
      throw invalidInput(coreMessage("core.error.page-missing", { page: index + 1 }));
    }
  }
}

export function validateCropMargins(crop: CropMargins): void {
  const { left, top, right, bottom } = crop;
  if ([left, top, right, bottom].some((value) => !Number.isFinite(value) || value < 0 || value >= 1)) {
    throw invalidInput();
  }
  if (left + right >= 1 || top + bottom >= 1) {
    throw invalidInput(coreMessage("core.error.crop-too-small"));
  }
}
