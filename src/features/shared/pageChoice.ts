import { parsePageRange } from "../../ui/primitives/pageRange";

/** Pages typed as `1-3, 8`. An empty text means every page. */
export function readPageChoice(text: string, pageCount: number) {
  const range = parsePageRange(text, pageCount);
  const isAll = !range.ok && range.reason === "empty";
  return {
    /** Zero-based and in the typed order, or undefined for every page. */
    pages: range.ok ? range.pages.map((page) => page - 1) : undefined,
    count: range.ok ? range.pages.length : pageCount,
    hasProblem: !range.ok && !isAll,
    includes: (page: number) => isAll || (range.ok && range.pages.includes(page)),
  };
}
