import { type PageSelection, validatePageSelection } from "../../pdf/pageSelection";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type PdfToImagesMessages = typeof import("./messages.vi").default;
export const message = messagesOf<PdfToImagesMessages>();

export const IMAGE_FORMATS = {
  jpg: { mimeType: "image/jpeg", extension: ".jpg" },
  png: { mimeType: "image/png", extension: ".png" },
  webp: { mimeType: "image/webp", extension: ".webp" },
} as const;

export const MIN_DPI = 36;
export const MAX_DPI = 600;
export const DEFAULT_QUALITY = 0.9;

export interface PdfToImagesInput {
  readonly file: InputFile;
  readonly pages?: PageSelection;
  readonly format: keyof typeof IMAGE_FORMATS;
  readonly dpi: number;
  /** Above 0 up to 1. PNG ignores it. */
  readonly quality?: number;
}

/** One image per page. */
export const pdfToImagesOperation = operationRef<PdfToImagesInput>(
  "pdf-to-images",
  ({ pages, format, dpi, quality = DEFAULT_QUALITY }) => {
    validatePageSelection(pages);
    if (!Object.hasOwn(IMAGE_FORMATS, format)) throw invalidInput();
    if (!(dpi >= MIN_DPI && dpi <= MAX_DPI)) throw invalidInput();
    if (!(quality > 0 && quality <= 1)) throw invalidInput();
  },
);
