import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type ExtractPagesMessages = typeof import("./messages.vi").default;
export const message = messagesOf<ExtractPagesMessages>();

export interface ExtractPagesInput {
  readonly file: InputFile;
  /** Zero-based pages in the order of the result. */
  readonly pageIndices: readonly number[];
  readonly outputName: string;
}

export const extractPagesOperation = operationRef<ExtractPagesInput>("extract-pages", ({ pageIndices }) => {
  if (pageIndices.length === 0) throw invalidInput(message("extract-pages.error.empty"));
});
