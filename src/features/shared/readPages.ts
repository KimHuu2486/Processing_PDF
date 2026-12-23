import { parsePageRange } from "../../ui/primitives/pageRange";

/**
 * Pages typed by the user as zero-based numbers, undefined for every page, or null while the text
 * is not usable.
 */
export function readPages(text: string, pageCount: number): readonly number[] | undefined | null {
  const range = parsePageRange(text, pageCount);
  if (range.ok) return range.pages.map((page) => page - 1);
  return range.reason === "empty" ? undefined : null;
}
