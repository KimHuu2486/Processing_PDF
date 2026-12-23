import { type PageSelection, validatePageSelection } from "../../pdf/pageSelection";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type PdfToPowerPointMessages = typeof import("./messages.vi").default;
export const message = messagesOf<PdfToPowerPointMessages>();

/** Sharp on a full-screen projector without making files needlessly large. */
export const DEFAULT_SLIDE_DPI = 150;

export interface PdfToPowerPointInput {
  readonly file: InputFile;
  readonly pages?: PageSelection;
  /** 72 to 300. */
  readonly dpi?: number;
}

export const pdfToPowerPointOperation = operationRef<PdfToPowerPointInput>(
  "pdf-to-powerpoint",
  ({ pages, dpi = DEFAULT_SLIDE_DPI }) => {
    validatePageSelection(pages);
    if (!(dpi >= 72 && dpi <= 300)) throw invalidInput();
  },
);
