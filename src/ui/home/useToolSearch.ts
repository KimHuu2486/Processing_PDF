import { useId, useMemo, useState, type KeyboardEvent } from "react";

import type { ToolItem } from "../tools";
import { searchTools } from "./searchTools";

/** State shared by the search field and its result list. */
export function useToolSearch(tools: readonly ToolItem[], options: { showAllWhenEmpty?: boolean } = {}) {
  const listId = useId();
  const inputId = `${listId}-input`;
  const [query, setQueryText] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const isSearching = query.trim() !== "";
  const results = useMemo(
    () => (isSearching ? searchTools(tools, query) : options.showAllWhenEmpty ? tools : []),
    [tools, query, isSearching, options.showAllWhenEmpty],
  );
  const optionId = (index: number) => `${listId}-${index}`;

  const setQuery = (text: string) => {
    setQueryText(text);
    setActiveIndex(0);
  };
  const focusInput = () => document.getElementById(inputId)?.focus();
  const clear = () => {
    setQuery("");
    focusInput();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.length > 0) {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const next = (activeIndex + delta + results.length) % results.length;
      setActiveIndex(next);
      document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && results.length > 0) {
      event.preventDefault();
      // A real click keeps link behaviour in one place.
      document.getElementById(optionId(activeIndex))?.click();
    } else if (event.key === "Escape" && query) {
      event.preventDefault();
      event.stopPropagation();
      clear();
    }
  };

  return {
    listId,
    inputId,
    query,
    setQuery,
    clear,
    focusInput,
    isSearching,
    results,
    activeIndex,
    optionId,
    onKeyDown,
  };
}

export type ToolSearchState = ReturnType<typeof useToolSearch>;
