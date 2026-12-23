import type { PageRotation } from "../../pdf/types";
import { invalidInput, isPageRotation } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type OrganizeMessages = typeof import("./messages.vi").default;
export const message = messagesOf<OrganizeMessages>();

export interface OrganizeInput {
  readonly file: InputFile;
  /** The pages of the result, in order. */
  readonly pages: ReadonlyArray<{
    /** Zero-based page in the source. */
    readonly pageIndex: number;
    /** Added to the rotation the page already has. */
    readonly rotation: PageRotation;
  }>;
  readonly outputName: string;
}

export const organizeOperation = operationRef<OrganizeInput>("organize", ({ pages }) => {
  if (pages.length === 0) throw invalidInput(message("organize.error.last-page"));
  if (!pages.every(({ rotation }) => isPageRotation(rotation))) throw invalidInput();
});
