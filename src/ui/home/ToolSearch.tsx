import { Search, X } from "lucide-react";

import { cn } from "../../lib/cn";
import { Button } from "../primitives/Button";
import { inputStyles } from "../primitives/fieldStyles";
import { Icon } from "../primitives/Icon";
import { IconButton } from "../primitives/IconButton";
import { useStrings } from "../uiContext";
import { ToolRow } from "./ToolRow";
import type { ToolSearchState } from "./useToolSearch";

export function ToolSearchField({
  search,
  autoFocus,
  className,
}: {
  search: ToolSearchState;
  autoFocus?: boolean;
  className?: string;
}) {
  const strings = useStrings();
  const hasList = search.results.length > 0;
  return (
    <div className={cn("relative min-w-0", className)}>
      <Icon icon={Search} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
      <input
        id={search.inputId}
        type="text"
        name="tool-search"
        role="combobox"
        aria-label={strings.search}
        aria-autocomplete="list"
        aria-expanded={hasList}
        aria-controls={hasList ? search.listId : undefined}
        aria-activedescendant={hasList ? search.optionId(search.activeIndex) : undefined}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="go"
        autoFocus={autoFocus}
        placeholder={strings.searchPlaceholder}
        value={search.query}
        onChange={(event) => search.setQuery(event.target.value)}
        onKeyDown={search.onKeyDown}
        className={cn(inputStyles, "min-h-12 pr-12 pl-10 text-ellipsis")}
      />
      {search.query && (
        <IconButton
          label={strings.clearSearch}
          icon={X}
          onPress={search.clear}
          className="absolute top-1/2 right-0.5 -translate-y-1/2"
        />
      )}
    </div>
  );
}

export function ToolSearchResults({
  search,
  onOpen,
}: {
  search: ToolSearchState;
  onOpen?: () => void;
}) {
  const strings = useStrings();
  const { results, isSearching } = search;
  return (
    <>
      <p role="status" className={cn(results.length > 0 ? "sr-only" : "px-3 py-3 text-base")}>
        {!isSearching
          ? ""
          : results.length > 0
            ? strings.searchResults(results.length)
            : strings.noSearchResults(search.query.trim())}
      </p>
      {isSearching && results.length === 0 && (
        <Button onPress={search.clear} className="mx-3">
          {strings.clearSearch}
        </Button>
      )}
      {results.length > 0 && (
        <div id={search.listId} role="listbox" aria-label={strings.search}>
          {results.map((tool, index) => (
            <ToolRow
              key={tool.id}
              tool={tool}
              description="always"
              option={{ id: search.optionId(index), isActive: index === search.activeIndex }}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </>
  );
}
