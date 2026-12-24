import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type RemovePagesMessages = typeof import("./messages.vi").default;
export const message = messagesOf<RemovePagesMessages>();

export interface RemovePagesInput {
  readonly file: InputFile;
  /** Zero-based pages to leave out. */
  readonly pageIndices: readonly number[];
  readonly outputName: string;
}

export const removePagesOperation = operationRef<RemovePagesInput>("remove-pages", ({ pageIndices }) => {
  if (pageIndices.length === 0) throw invalidInput(message("remove-pages.error.empty"));
});
