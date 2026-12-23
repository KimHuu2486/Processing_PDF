import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type FlattenMessages = typeof import("./messages.vi").default;
export const message = messagesOf<FlattenMessages>();

export interface FlattenInput {
  readonly file: InputFile;
  /** Form fields become part of the page. */
  readonly fields: boolean;
  /** Notes, highlights, stamps and drawings become part of the page. Links stay. */
  readonly annotations: boolean;
  readonly outputName: string;
}

export const flattenOperation = operationRef<FlattenInput>("flatten", ({ fields, annotations }) => {
  if (!fields && !annotations) throw invalidInput(message("flatten.error.nothing-chosen"));
});
