import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type RedactMessages = typeof import("./messages.vi").default;
export const message = messagesOf<RedactMessages>();

export const REDACT_DPI = { min: 100, max: 300, default: 200 } as const;
const MAX_AREAS = 10_000;

/** In points from the top left corner of the page as displayed: turned, cropped and scaled by its unit. */
export interface RedactArea {
  /** Zero-based. */
  readonly pageIndex: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface RedactInput {
  readonly file: InputFile;
  readonly areas: readonly RedactArea[];
  /** Sharpness of the pages that become images. */
  readonly dpi?: number;
  readonly outputName: string;
}

export const areaError = (pageIndex: number) => invalidInput(message("redact.error.area", { page: pageIndex + 1 }));

export const redactOperation = operationRef<RedactInput>("redact", ({ areas, dpi = REDACT_DPI.default }) => {
  if (areas.length === 0 || areas.length > MAX_AREAS) throw invalidInput(message("redact.error.no-areas"));
  for (const { pageIndex, x, y, width, height } of areas) {
    const isValid = Number.isInteger(pageIndex) && pageIndex >= 0 && [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0;
    if (!isValid) throw areaError(Number.isInteger(pageIndex) ? pageIndex : 0);
  }
  const { min, max } = REDACT_DPI;
  if (!(dpi >= min && dpi <= max)) throw invalidInput(message("redact.error.settings", { min, max }));
});
