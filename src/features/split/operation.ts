import type { PageRange } from "../../pdf/types";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type SplitMessages = typeof import("./messages.vi").default;
export const message = messagesOf<SplitMessages>();

export interface SplitInput {
  readonly file: InputFile;
  readonly range: PageRange;
  readonly outputName: string;
}

/** The range depends on the document, so the operation itself checks it. */
export const splitOperation = operationRef<SplitInput>("split", () => {});

export type SplitMethod =
  /** One file per range, in this order. Ranges may overlap. */
  | { readonly kind: "ranges"; readonly ranges: readonly PageRange[] }
  | { readonly kind: "single" }
  /** A new file after every `size` pages. */
  | { readonly kind: "every"; readonly size: number }
  | { readonly kind: "parity"; readonly pages: "odd" | "even" | "both" };

export interface SplitFilesInput {
  readonly file: InputFile;
  readonly method: SplitMethod;
}

/** Ranges are checked against the document by the operation itself. */
export const splitFilesOperation = operationRef<SplitFilesInput>("split-files", ({ method }) => {
  switch (method.kind) {
    case "ranges":
      if (method.ranges.length === 0) throw invalidInput(message("split.error.no-ranges"));
      return;
    case "single":
      return;
    case "every":
      if (!Number.isInteger(method.size) || method.size < 1) throw invalidInput(message("split.error.every"));
      return;
    case "parity":
      if (["odd", "even", "both"].includes(method.pages)) return;
  }
  throw invalidInput();
});
