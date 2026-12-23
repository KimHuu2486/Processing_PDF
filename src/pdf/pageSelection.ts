import type { OperationContext } from "../platform/job";
import type { Message } from "../platform/messages";
import { invalidInput, validatePageIndices } from "./validation";

/** Zero-based pages in output order; every page when left out. */
export type PageSelection = readonly number[] | undefined;

/** The part that can be checked without opening the document. */
export function validatePageSelection(pages: PageSelection): void {
  if (!pages) return;
  if (pages.length === 0 || new Set(pages).size !== pages.length) throw invalidInput();
  validatePageIndices(pages, Number.POSITIVE_INFINITY);
}

export function selectPages(pages: PageSelection, pageCount: number): readonly number[] {
  if (!pages) return Array.from({ length: pageCount }, (_, index) => index);
  validatePageSelection(pages);
  validatePageIndices(pages, pageCount);
  return pages;
}

/** Handles pages one after another and reports each finished one. */
export async function eachPage(
  indices: readonly number[],
  context: OperationContext,
  message: (params: { page: number; total: number }) => Message,
  handle: (index: number, position: number) => Promise<void>,
): Promise<void> {
  for (const [position, index] of indices.entries()) {
    context.signal.throwIfAborted();
    await handle(index, position);
    context.progress({
      phase: "processing",
      fraction: (position + 1) / indices.length,
      message: message({ page: position + 1, total: indices.length }),
    });
  }
}
