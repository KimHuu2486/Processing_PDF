import { type PageSelection, validatePageSelection } from "../../pdf/pageSelection";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export const message = messagesOf<typeof import("./messages.vi").default>();

export interface PageColorsInput {
  readonly file: InputFile;
  readonly pages?: PageSelection;
  readonly outputName: string;
}

const validate = ({ pages }: PageColorsInput) => validatePageSelection(pages);

export const grayscaleOperation = operationRef<PageColorsInput>("grayscale", validate);
export const invertOperation = operationRef<PageColorsInput>("invert", validate);
