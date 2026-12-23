import type { PageRotation } from "../../pdf/types";
import { invalidInput, isPageRotation } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type OrganizeMessages = typeof import("./messages.vi").default;
export const message = messagesOf<OrganizeMessages>();

export interface OrganizedPage {
  /** Zero-based page in the source. */
  readonly pageIndex: number;
  /** Added to the rotation the page already has. */
  readonly rotation: PageRotation;
  /** An empty page that looks the same size as this page, instead of the page itself. */
  readonly isBlank?: boolean;
}

export interface OrganizeInput {
  readonly file: InputFile;
  /** The pages of the result, in order. */
  readonly pages: readonly OrganizedPage[];
  readonly outputName: string;
}

export const MAX_BLANK_PAGES = 1000;

export const organizeOperation = operationRef<OrganizeInput>("organize", ({ pages }) => {
  const blank = pages.filter(({ isBlank }) => isBlank).length;
  if (blank === pages.length) throw invalidInput(message("organize.error.last-page"));
  if (blank > MAX_BLANK_PAGES) throw invalidInput(message("organize.error.too-many-blank", { max: MAX_BLANK_PAGES }));
  if (!pages.every(({ rotation }) => isPageRotation(rotation))) throw invalidInput();
});
