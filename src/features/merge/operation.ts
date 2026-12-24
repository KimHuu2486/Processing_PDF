import { JobError } from "../../platform/errors";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type MergeMessages = typeof import("./messages.vi").default;
export const message = messagesOf<MergeMessages>();

export interface MergeInput {
  /** In output order. */
  readonly files: readonly InputFile[];
  readonly outputName: string;
}

export const mergeOperation = operationRef<MergeInput>("merge", ({ files }) => {
  if (files.length < 2) {
    throw new JobError("invalid-input", { message: message("merge.error.too-few") });
  }
});

export interface MergeAlternateInput {
  /** Files take turns in this order, one page at a time. */
  readonly sources: ReadonlyArray<{
    readonly file: InputFile;
    /** Reads this file from its last page, as for back sides scanned in one go. */
    readonly reverse: boolean;
  }>;
  readonly outputName: string;
}

export const mergeAlternateOperation = operationRef<MergeAlternateInput>("merge-alternate", ({ sources }) => {
  if (sources.length < 2) {
    throw new JobError("invalid-input", { message: message("merge.error.too-few") });
  }
});
