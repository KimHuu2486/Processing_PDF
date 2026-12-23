import { isPaperSize, type PaperSize } from "../../pdf/paperSize";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type PageSizeMessages = typeof import("./messages.vi").default;
export const message = messagesOf<PageSizeMessages>();

const MAX_MARGIN = 1440;

export interface ResizePagesInput {
  readonly file: InputFile;
  /** Zero-based. Every page when omitted. */
  readonly pageIndices?: readonly number[];
  readonly size: PaperSize;
  /** `auto` turns the paper to suit each page as displayed. */
  readonly orientation: "auto" | "portrait" | "landscape";
  /** Scale the content to fit the paper, or keep its size. Always centred. */
  readonly content: "fit" | "keep";
  readonly outputName: string;
}

function checkPages(pageIndices: readonly number[] | undefined): void {
  if (pageIndices?.length === 0) throw invalidInput(message("page-size.error.no-pages"));
}

export const resizePagesOperation = operationRef<ResizePagesInput>(
  "resize-pages",
  ({ pageIndices, size, orientation, content }) => {
    checkPages(pageIndices);
    if (!isPaperSize(size)) throw invalidInput(message("page-size.error.paper"));
    if (!["auto", "portrait", "landscape"].includes(orientation) || !["fit", "keep"].includes(content)) throw invalidInput();
  },
);

export interface PageMarginsInput {
  readonly file: InputFile;
  /** Zero-based. Every page when omitted. */
  readonly pageIndices?: readonly number[];
  /** In points, on the sides as displayed. */
  readonly margins: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** Make the page larger, or keep it and shrink the content. */
  readonly mode: "expand" | "shrink";
  readonly outputName: string;
}

export const pageMarginsOperation = operationRef<PageMarginsInput>("page-margins", ({ pageIndices, margins, mode }) => {
  checkPages(pageIndices);
  const values = [margins.top, margins.right, margins.bottom, margins.left];
  if (!values.every((value) => value >= 0 && value <= MAX_MARGIN) || !values.some((value) => value > 0)) {
    throw invalidInput(message("page-size.error.margins"));
  }
  if (!["expand", "shrink"].includes(mode)) throw invalidInput();
});
