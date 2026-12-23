import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { findMatches, joinItems, textPieces, type SearchOptions, type TextMatch } from "./textSearch";

const TYPING_PAUSE_MS = 200;
const REPORT_EVERY_MS = 150;

/** A match on the screen: zero-based page and position in the matches of that page. */
export interface ActiveMatch {
  readonly page: number;
  readonly index: number;
}
interface Found {
  /** The search these matches belong to. */
  readonly key: string;
  readonly pages: readonly (readonly TextMatch[])[];
  readonly hasText: boolean;
}

const NOTHING: Found = { key: "", pages: [], hasText: false };

const countOf = (pages: Found["pages"]) => pages.reduce((sum, { length }) => sum + length, 0);

/** The match after or before another one, going round at the ends. */
export function stepMatch(pages: Found["pages"], from: ActiveMatch, direction: 1 | -1): ActiveMatch {
  const inPage = from.index + direction;
  if (inPage >= 0 && inPage < (pages[from.page]?.length ?? 0)) return { page: from.page, index: inPage };
  for (let step = 1; step <= pages.length; step++) {
    const page = (from.page + direction * step + pages.length * 2) % pages.length;
    const { length } = pages[page];
    if (length > 0) return { page, index: direction === 1 ? 0 : length - 1 };
  }
  return from;
}

/** Position of a match in the whole document, from 1. */
export const matchNumber = (pages: Found["pages"], { page, index }: ActiveMatch) =>
  countOf(pages.slice(0, page)) + index + 1;

/** Searches the text of all pages, a page at a time. `page` is where the user is. */
export function useTextSearch(document: PDFDocumentProxy, page: number) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<SearchOptions>({ matchCase: false, matchMarks: false });
  const [found, setFound] = useState<Found>(NOTHING);
  const [active, setActive] = useState<ActiveMatch | null>(null);
  const texts = useRef<string[]>([]);
  const key = query.trim() ? JSON.stringify([query, options]) : "";

  const startPage = useEffectEvent(() => page);
  useEffect(() => {
    if (!key) return;
    let isCurrent = true;
    const [wanted, how] = JSON.parse(key) as [string, SearchOptions];

    async function search() {
      const from = startPage();
      const pages: TextMatch[][] = [];
      let hasText = false;
      let first: ActiveMatch | null = null;
      let reported = performance.now();
      for (let index = 0; index < document.numPages; index++) {
        if (texts.current[index] === undefined) {
          const content = await document.getPage(index + 1).then(
            (page) => page.getTextContent(),
            () => ({ items: [] }),
          );
          texts.current[index] = joinItems(textPieces(content.items)).text;
          if (!isCurrent) return;
        }
        const text = texts.current[index];
        hasText ||= /\S/.test(text);
        pages.push(findMatches(text, wanted, how));
        if (!first && index >= from && pages[index].length > 0) {
          first = { page: index, index: 0 };
          setActive(first);
        }
        if (performance.now() - reported > REPORT_EVERY_MS) {
          setFound({ key, pages: [...pages], hasText });
          // Lets the page be drawn when all texts are already known.
          await new Promise((done) => setTimeout(done));
          if (!isCurrent) return;
          reported = performance.now();
        }
      }
      setFound({ key, pages, hasText });
      const earlier = pages.findIndex(({ length }) => length > 0);
      if (!first && earlier >= 0) setActive({ page: earlier, index: 0 });
    }

    const timer = setTimeout(() => void search(), TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
      setActive(null);
    };
  }, [document, key]);

  const isShown = key !== "" && found.key === key;
  const pages = isShown ? found.pages : NOTHING.pages;
  const isDone = pages.length === document.numPages;
  const step = (direction: 1 | -1) => {
    if (active && countOf(pages) > 0) setActive(stepMatch(pages, active, direction));
  };
  return {
    query,
    setQuery,
    options,
    setOptions,
    pages,
    active: isShown ? active : null,
    total: countOf(pages),
    number: isShown && active ? matchNumber(pages, active) : 0,
    /** Pages searched so far, or null when the search is over or there is none. */
    scanned: key === "" || isDone ? null : pages.length,
    hasNoText: isDone && !found.hasText,
    isSearching: key !== "",
    next: () => step(1),
    previous: () => step(-1),
  };
}

export type TextSearch = ReturnType<typeof useTextSearch>;
