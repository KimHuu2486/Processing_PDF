import { type PageSelection, validatePageSelection } from "../../pdf/pageSelection";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type PdfToTextMessages = typeof import("./messages.vi").default;
export const message = messagesOf<PdfToTextMessages>();

export const PAGE_SEPARATORS = ["form-feed", "blank-line", "rule"] as const;

export interface PdfToTextInput {
  readonly file: InputFile;
  readonly pages?: PageSelection;
  /** `rule` writes `--- 3 ---` above the text of page 3. */
  readonly pageSeparator: (typeof PAGE_SEPARATORS)[number];
}

export const pdfToTextOperation = operationRef<PdfToTextInput>("pdf-to-text", ({ pages, pageSeparator }) => {
  validatePageSelection(pages);
  if (!PAGE_SEPARATORS.includes(pageSeparator)) throw invalidInput();
});
