import { DETAIL_KEYS, type EditableDetails } from "../../pdf/detailKeys";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type MetadataMessages = typeof import("./messages.vi").default;
export const message = messagesOf<MetadataMessages>();

export interface ReadMetadataInput {
  readonly file: InputFile;
}

/** Returns one JSON file that holds `DocumentDetails`. */
export const readMetadataOperation = operationRef<ReadMetadataInput>("read-metadata", () => {});

export interface EditMetadataInput {
  readonly file: InputFile;
  /** Details to change. An empty text removes one; omitted details stay. */
  readonly details: EditableDetails;
  readonly outputName: string;
}

export const editMetadataOperation = operationRef<EditMetadataInput>("edit-metadata", ({ details }) => {
  const values = DETAIL_KEYS.flatMap((key) => details[key] ?? []);
  if (values.length === 0) throw invalidInput(message("metadata.error.no-change"));
  if (values.some((value) => /[^\P{Cc}\t\n\r]|\p{Cs}/u.test(value))) throw invalidInput(message("metadata.error.characters"));
});

export interface ClearMetadataInput {
  readonly file: InputFile;
  readonly outputName: string;
}

export const clearMetadataOperation = operationRef<ClearMetadataInput>("clear-metadata", () => {});
