import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { IconButton } from "../../ui/primitives/IconButton";
import type { ViewerMessages } from "./messages";
import type { OutlineEntry } from "./viewerDocument";

/** Deeper levels stay readable in a narrow panel. */
const MAX_INDENT = 4;

export interface OutlineProps {
  entries: readonly OutlineEntry[];
  onSelect: (entry: OutlineEntry) => void;
  level?: number;
}

function OutlineItem({ entry, onSelect, level }: { entry: OutlineEntry; onSelect: OutlineProps["onSelect"]; level: number }) {
  const { t } = useI18n<ViewerMessages>();
  const [isOpen, setOpen] = useState(entry.isOpen);
  const title = entry.title || t("viewer.bookmarks.untitled");
  const hasChildren = entry.children.length > 0;
  return (
    <li>
      <div className="flex items-start">
        {hasChildren ? (
          <IconButton
            label={t(isOpen ? "viewer.bookmarks.collapse" : "viewer.bookmarks.expand", { title })}
            icon={isOpen ? ChevronDown : ChevronRight}
            onPress={() => setOpen(!isOpen)}
          />
        ) : (
          <span className="w-11 shrink-0" />
        )}
        {entry.target || entry.address ? (
          <button
            type="button"
            onClick={() => onSelect(entry)}
            className="min-h-11 min-w-0 flex-1 cursor-pointer rounded-md px-2 py-2.5 text-left wrap-anywhere hover:bg-text/8"
          >
            {title}
          </button>
        ) : (
          <span className="min-h-11 min-w-0 flex-1 px-2 py-2.5 text-text-2 wrap-anywhere">{title}</span>
        )}
      </div>
      {hasChildren && isOpen && <Outline entries={entry.children} onSelect={onSelect} level={level + 1} />}
    </li>
  );
}

export function Outline({ entries, onSelect, level = 0 }: OutlineProps) {
  return (
    <ul className={level > 0 && level <= MAX_INDENT ? "pl-4" : undefined}>
      {entries.map((entry, index) => (
        <OutlineItem key={index} entry={entry} onSelect={onSelect} level={level} />
      ))}
    </ul>
  );
}
