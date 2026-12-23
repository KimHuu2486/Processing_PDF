import { ChevronDown, ChevronUp, X } from "lucide-react";
import type { Ref } from "react";

import { useI18n } from "../../platform/i18n";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { inputStyles } from "../../ui/primitives/fieldStyles";
import { IconButton } from "../../ui/primitives/IconButton";
import type { ViewerMessages } from "./messages";
import type { TextSearch } from "./useTextSearch";

export interface SearchBarProps {
  search: TextSearch;
  pageCount: number;
  onClose: () => void;
  inputRef: Ref<HTMLInputElement>;
}

export function SearchBar({ search, pageCount, onClose, inputRef }: SearchBarProps) {
  const { t } = useI18n<ViewerMessages>();
  const { options, setOptions, total, scanned } = search;
  const status = !search.isSearching
    ? ""
    : search.hasNoText
      ? t("viewer.find.no-text")
      : total > 0
        ? t("viewer.find.position", { current: search.number, total })
        : scanned === null
          ? t("viewer.find.none")
          : "";
  return (
    <div
      role="search"
      aria-label={t("viewer.find.label")}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="flex shrink-0 flex-wrap items-center gap-x-3 border-b border-border bg-surface px-2 py-1 md:px-4"
    >
      <div className="flex w-full min-w-0 items-center md:w-auto">
        <input
          ref={inputRef}
          autoFocus
          type="text"
          aria-label={t("viewer.find.label")}
          value={search.query}
          onChange={(event) => search.setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Enter also ends a word that is still being composed.
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (event.shiftKey) search.previous();
            else search.next();
          }}
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          className={`${inputStyles} md:w-72`}
        />
        <IconButton label={t("viewer.find.previous")} icon={ChevronUp} isDisabled={total === 0} onPress={search.previous} />
        <IconButton label={t("viewer.find.next")} icon={ChevronDown} isDisabled={total === 0} onPress={search.next} />
        <IconButton label={t("viewer.find.close")} icon={X} onPress={onClose} className="md:order-last" />
      </div>
      <p role="status" className="min-w-10 py-2 text-sm tabular-nums">
        {status}
      </p>
      {search.isSearching && scanned !== null && (
        <p className="text-sm text-text-2 tabular-nums">{t("viewer.find.scanning", { done: scanned, count: pageCount })}</p>
      )}
      <Checkbox
        label={t("viewer.find.marks")}
        isSelected={options.matchMarks}
        onChange={(matchMarks) => setOptions({ ...options, matchMarks })}
      />
      <Checkbox
        label={t("viewer.find.case")}
        isSelected={options.matchCase}
        onChange={(matchCase) => setOptions({ ...options, matchCase })}
      />
    </div>
  );
}
