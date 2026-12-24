import { type PageSelection, validatePageSelection } from "../../pdf/pageSelection";
import type { InputFile } from "../../platform/job";
import { operationRef } from "../../platform/operation";

export interface ExtractImagesInput {
  readonly file: InputFile;
  readonly pages?: PageSelection;
}

/** The pictures inside the file, rather than pictures of its pages. */
export const extractImagesOperation = operationRef<ExtractImagesInput>("extract-images", ({ pages }) =>
  validatePageSelection(pages));
