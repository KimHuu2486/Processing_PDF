import type { InputFile } from "../../platform/job";
import { invalidInput } from "../../pdf/validation";
import { operationRef } from "../../platform/operation";

export interface ZipInput {
  readonly files: readonly InputFile[];
  readonly outputName: string;
}

export const zipOperation = operationRef<ZipInput>("zip", ({ files }) => {
  if (files.length === 0) throw invalidInput();
});
