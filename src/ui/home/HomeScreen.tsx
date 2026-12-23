import { useCallback, useId, useMemo, type ReactNode } from "react";

import { DropOverlay } from "../files/DropOverlay";
import { FileButton } from "../files/FileButton";
import { useFileIntake } from "../files/useFileIntake";
import type { ToolCategory, ToolItem } from "../tools";
import { useStrings } from "../uiContext";
import { CategoryNav } from "./CategoryNav";
import { ToolRow } from "./ToolRow";
import { ToolSearchField, ToolSearchResults } from "./ToolSearch";
import { useCurrentSection } from "./useCurrentSection";
import { useSearchShortcut } from "./useSearchShortcut";
import { useToolSearch } from "./useToolSearch";

const RECENT_LIMIT = 4;

export interface HomeScreenProps {
  title: string;
  /** Label of the button that opens a file before a tool is chosen. */
  openLabel: string;
  tools: readonly ToolItem[];
  categories: readonly ToolCategory[];
  /** Tool ids, newest first. Unknown ids are skipped. */
  recent: readonly string[];
  /** Files that were chosen, dropped or pasted before a tool. */
  onOpenFiles: (files: File[]) => void;
  /** Shown after the list, for example the hidden tools line of local-only mode. */
  notice?: ReactNode;
}

function ToolGroup({ id, title, tools }: { id: string; title: string; tools: readonly ToolItem[] }) {
  return (
    <section aria-labelledby={id} className="pb-6">
      <h2
        id={id}
        tabIndex={-1}
        className="scroll-mt-32 px-3 pb-1 text-lg font-semibold outline-none lg:scroll-mt-20"
      >
        {title}
      </h2>
      <ul className="grid gap-x-4 md:grid-cols-2 xl:grid-cols-3">
        {tools.map((tool) => (
          <li key={tool.id} className="min-w-0">
            <ToolRow tool={tool} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomeScreen({
  title,
  openLabel,
  tools,
  categories,
  recent,
  onOpenFiles,
  notice,
}: HomeScreenProps) {
  const strings = useStrings();
  const baseId = useId();
  const search = useToolSearch(tools);
  const isOver = useFileIntake(onOpenFiles);
  useSearchShortcut(search.focusInput);

  const groups = useMemo(
    () =>
      categories
        .map((category) => ({
          ...category,
          tools: tools.filter((tool) => tool.category === category.id),
        }))
        .filter((group) => group.tools.length > 0),
    [categories, tools],
  );
  const groupIds = useMemo(() => groups.map((group) => group.id), [groups]);
  const headingId = useCallback((id: string) => `${baseId}-${id}`, [baseId]);
  const current = useCurrentSection(groupIds, headingId);

  const pinned = tools.filter((tool) => tool.pinned);
  const recentTools = recent
    .flatMap((id) => tools.find((tool) => tool.id === id) ?? [])
    .slice(0, RECENT_LIMIT);

  const jumpTo = (id: string) => {
    const heading = document.getElementById(headingId(id));
    heading?.scrollIntoView({ block: "start" });
    heading?.focus({ preventScroll: true });
  };

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 outline-none md:px-6 md:pt-8 lg:px-8"
    >
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="mt-3 flex flex-col gap-2 pb-3 md:flex-row lg:pb-6">
        <ToolSearchField search={search} className="flex-1" />
        <FileButton multiple onFiles={onOpenFiles} className="min-h-12">
          {openLabel}
        </FileButton>
      </div>
      {search.isSearching ? (
        <div className="min-h-[60dvh] pb-6">
          <ToolSearchResults search={search} />
        </div>
      ) : (
        <div className="lg:flex lg:gap-6">
          <CategoryNav categories={groups} current={current} onSelect={jumpTo} />
          <div className="-mx-3 min-w-0 flex-1 pt-4 lg:mx-0 lg:pt-0">
            {pinned.length > 0 && (
              <ToolGroup id={`${baseId}-pinned`} title={strings.pinnedTools} tools={pinned} />
            )}
            {recentTools.length > 0 && (
              <ToolGroup id={`${baseId}-recent`} title={strings.recentTools} tools={recentTools} />
            )}
            {groups.map((group) => (
              <ToolGroup
                key={group.id}
                id={headingId(group.id)}
                title={group.title}
                tools={group.tools}
              />
            ))}
            {notice && <div className="px-3 pb-6 text-sm text-text-2">{notice}</div>}
          </div>
        </div>
      )}
      {isOver && <DropOverlay />}
    </main>
  );
}
