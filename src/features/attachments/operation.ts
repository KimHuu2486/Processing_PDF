import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type AttachmentsMessages = typeof import("./messages.vi").default;
export const message = messagesOf<AttachmentsMessages>();

export interface ExtractAttachmentsInput {
  readonly file: InputFile;
}

export const extractAttachmentsOperation = operationRef<ExtractAttachmentsInput>("extract-attachments", () => {});

export interface AddAttachmentsInput {
  readonly file: InputFile;
  /** Files of any type. A name that is taken gets a number. */
  readonly attachments: readonly InputFile[];
  readonly outputName: string;
}

export const addAttachmentsOperation = operationRef<AddAttachmentsInput>("add-attachments", ({ attachments }) => {
  if (attachments.length === 0) throw invalidInput(message("attachments.error.empty"));
});
