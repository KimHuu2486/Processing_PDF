import type { PageRange } from "../../pdf/types";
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
