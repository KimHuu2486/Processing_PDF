import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/cn";
import { useI18n } from "../../platform/i18n";
import { IconButton } from "../../ui/primitives/IconButton";
import { visible, type BookmarkItem } from "./bookmarkItems";
import type { BookmarksMessages } from "./operation";

/** Deeper levels stay at this one, or narrow screens would have no room for the names. */
const MAX_SHOWN_DEPTH = 6;

export interface BookmarkRowsProps {
  items: readonly BookmarkItem[];
  selectedId: string | null;
  collapsed: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  /** Shown below the selected row. */
  form: ReactNode;
}

export function BookmarkRows({ items, selectedId, collapsed, onSelect, onToggle, form }: BookmarkRowsProps) {
  const { t } = useI18n<BookmarksMessages>();
  return (
    <ul aria-label={t("bookmarks.list")} className="min-w-0 rounded-md border border-border bg-surface">
      {visible(items, collapsed).map(({ item: { id, depth, content }, hasChildren }) => {
        const isSelected = id === selectedId;
        const title = content.title.trim() || t("bookmarks.untitled");
        const target =
          content.pageIndex !== null
            ? t("bookmarks.page", { page: content.pageIndex + 1 })
            : content.uri && t("bookmarks.link");
        return (
          <li key={id} aria-level={depth + 1} className="border-b border-border last:border-b-0">
            <div
              className={cn("flex min-w-0 items-center", isSelected && "bg-select-subtle")}
              style={{ paddingLeft: Math.min(depth, MAX_SHOWN_DEPTH) * 16 }}
            >
              {hasChildren && (
                <IconButton
                  label={t(collapsed.has(id) ? "bookmarks.expand" : "bookmarks.collapse", { title })}
                  icon={collapsed.has(id) ? ChevronRight : ChevronDown}
                  onPress={() => onToggle(id)}
                />
              )}
              <button
                type="button"
                aria-expanded={isSelected}
                onClick={() => onSelect(id)}
                className={cn(
                  "flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md py-2 pr-3 text-left hover:bg-text/8 focus-visible:-outline-offset-2",
                  hasChildren ? "pl-1" : "pl-3",
                )}
              >
                <span
                  className={cn(
                    "min-w-0 flex-1 wrap-anywhere",
                    content.bold && "font-semibold",
                    (content.italic || !content.title.trim()) && "italic",
                  )}
                >
                  {title}
                </span>
                {target && <span className="shrink-0 text-sm text-text-2 tabular-nums">{target}</span>}
              </button>
            </div>
            {isSelected && form}
          </li>
        );
      })}
    </ul>
  );
}
