import { isPaperSize, type PaperSize } from "../../pdf/paperSize";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type PageLayoutMessages = typeof import("./messages.vi").default;
export const message = messagesOf<PageLayoutMessages>();

const MAX_PER_SIDE = 10;
/** Pages smaller than this are not readable, in points. */
const MIN_CELL = 10;

export interface NUpInput {
  readonly file: InputFile;
  readonly columns: number;
  readonly rows: number;
  readonly size: PaperSize;
  /** `auto` picks the direction in which the first page becomes larger. */
  readonly orientation: "auto" | "portrait" | "landscape";
  /** Around the sheet, in points. */
  readonly margin: number;
  /** Between pages, in points. */
  readonly gap: number;
  /** Fill row by row or column by column. */
  readonly order: "rows" | "columns";
  readonly outputName: string;
}

/** The pages stay large enough to read. */
export function hasRoom(size: PaperSize, columns: number, rows: number, margin: number, gap: number): boolean {
  const isCount = (value: number) => Number.isInteger(value) && value >= 1 && value <= MAX_PER_SIDE;
  // The shorter side must have room for the longer direction of the grid.
  const free = Math.min(size.width, size.height) - 2 * margin - (Math.max(columns, rows) - 1) * gap;
  return (
    isPaperSize(size) && isCount(columns) && isCount(rows) && margin >= 0 && gap >= 0 &&
    free / Math.max(columns, rows) >= MIN_CELL
  );
}

function checkSheet(...sheet: Parameters<typeof hasRoom>): void {
  if (!hasRoom(...sheet)) throw invalidInput(message("page-layout.error.settings"));
}

export const nUpOperation = operationRef<NUpInput>("n-up", ({ columns, rows, size, orientation, margin, gap, order }) => {
  checkSheet(size, columns, rows, margin, gap);
  if (!["auto", "portrait", "landscape"].includes(orientation) || !["rows", "columns"].includes(order)) throw invalidInput();
});

export interface BookletInput {
  readonly file: InputFile;
  /** The sheet before folding. It is always used in landscape. */
  readonly size: PaperSize;
  /** Around each page, in points. */
  readonly margin: number;
  /** The folded edge: left for most languages, right for right-to-left books. */
  readonly binding: "left" | "right";
  readonly outputName: string;
}

/** The result is for two-sided printing, turned over on the short edge. */
export const bookletOperation = operationRef<BookletInput>("booklet", ({ size, margin, binding }) => {
  checkSheet(size, 2, 1, margin, 2 * margin);
  if (!["left", "right"].includes(binding)) throw invalidInput();
});

export interface SplitHalvesInput {
  readonly file: InputFile;
  /** Zero-based pages to cut. Every page when omitted; others are kept whole. */
  readonly pageIndices?: readonly number[];
  /** The two halves as displayed. */
  readonly cut: "left-right" | "top-bottom";
  /** Puts the right or bottom half first. */
  readonly reverse: boolean;
  readonly outputName: string;
}

export const splitHalvesOperation = operationRef<SplitHalvesInput>("split-halves", ({ pageIndices, cut }) => {
  if (pageIndices?.length === 0) throw invalidInput(message("page-layout.error.no-pages"));
  if (!["left-right", "top-bottom"].includes(cut)) throw invalidInput();
});
