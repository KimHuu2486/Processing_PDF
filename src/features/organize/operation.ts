import { isPaperSize, type PaperSize } from "../../pdf/paperSize";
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

const MAX_BLANK_PAGES = 1000;

export interface InsertBlankPagesInput {
  readonly file: InputFile;
  readonly insertions: ReadonlyArray<{
    /** Number of source pages in front: 0 is the start, the page count the end. */
    readonly position: number;
    readonly count: number;
    /** Defaults to the size of the page in front, or behind at the start. */
    readonly size?: PaperSize;
  }>;
  readonly outputName: string;
}

export const insertBlankPagesOperation = operationRef<InsertBlankPagesInput>("insert-blank-pages", ({ insertions }) => {
  const total = insertions.reduce((sum, { count }) => sum + count, 0);
  const isValid = insertions.every(
    ({ position, count }) => Number.isInteger(position) && position >= 0 && Number.isInteger(count) && count > 0,
  );
  if (insertions.length === 0 || !isValid || total > MAX_BLANK_PAGES) throw invalidInput(message("organize.error.insert"));
  if (insertions.some(({ size }) => size && !isPaperSize(size))) throw invalidInput(message("organize.error.paper-size"));
});

export interface ReversePagesInput {
  readonly file: InputFile;
  readonly outputName: string;
}

export const reversePagesOperation = operationRef<ReversePagesInput>("reverse-pages", () => {});
