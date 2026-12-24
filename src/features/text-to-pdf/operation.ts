import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type TextToPdfMessages = typeof import("./messages.vi").default;
export const message = messagesOf<TextToPdfMessages>();

/** Points, portrait. */
export const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const;
export const DEFAULT_FONT_SIZE = 11;

export interface TextToPdfInput {
  readonly file: InputFile;
  readonly pageSize?: keyof typeof PAGE_SIZES;
  /** 6 to 36 points. */
  readonly fontSize?: number;
  readonly outputName: string;
}

function validate({ pageSize = "a4", fontSize = DEFAULT_FONT_SIZE }: TextToPdfInput): void {
  if (!Object.hasOwn(PAGE_SIZES, pageSize) || !(fontSize >= 6 && fontSize <= 36)) throw invalidInput();
}

export const txtToPdfOperation = operationRef<TextToPdfInput>("txt-to-pdf", validate);
export const markdownToPdfOperation = operationRef<TextToPdfInput>("markdown-to-pdf", validate);
