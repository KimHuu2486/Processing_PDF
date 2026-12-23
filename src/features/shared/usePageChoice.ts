import { useState } from "react";

import { parsePageRange } from "../../ui/primitives/pageRange";

/** Pages typed as `1-3, 8`. An empty field means every page. */
export function usePageChoice(pageCount: number) {
  const [text, setText] = useState("");
  const range = parsePageRange(text, pageCount);
  const isAll = !range.ok && range.reason === "empty";
  return {
    /** Also what a result depends on: the page numbers are a new list on every render. */
    text,
    onChange: setText,
    /** Zero-based and in the typed order, or undefined for every page. */
    pages: range.ok ? range.pages.map((page) => page - 1) : undefined,
    count: range.ok ? range.pages.length : pageCount,
    hasProblem: !range.ok && !isAll,
    includes: (page: number) => isAll || (range.ok && range.pages.includes(page)),
    reset: () => setText(""),
  };
}

export type PageChoice = ReturnType<typeof usePageChoice>;
