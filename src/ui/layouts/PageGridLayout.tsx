import type { ReactNode } from "react";

import { useHasNoSidePanel } from "../lib/useMediaQuery";
import { SelectionBar, type SelectionAction } from "../pages/SelectionBar";
import { SettingsPanel } from "../primitives/SettingsPanel";
import { SkipLink } from "../shell/SkipLink";
import { useStrings } from "../uiContext";
import { BottomBar } from "./BottomBar";

export interface PageGridLayoutProps {
  /** A ToolHeader. */
  header: ReactNode;
  /** For example "Contract.pdf, 24 pages". */
  summary: ReactNode;
  grid: ReactNode;
  selectionActions: readonly SelectionAction[];
  /** Name of the output file and other options. */
  settings?: ReactNode;
  /** An ActionBar. */
  action: ReactNode;
}

/** Header and action area stay in place; only the grid scrolls. */
export function PageGridLayout({
  header,
  summary,
  grid,
  selectionActions,
  settings,
  action,
}: PageGridLayoutProps) {
  const strings = useStrings();
  const isNarrow = useHasNoSidePanel();

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <SkipLink />
      {header}
      <div className="flex min-h-0 flex-1">
        <main id="main" tabIndex={-1} className="@container flex min-w-0 flex-1 flex-col outline-none">
          <div className="flex min-h-11 shrink-0 items-center gap-2 border-b border-border bg-surface px-4 text-sm text-text-2 @min-[48rem]:px-6 @min-[64rem]:px-8">
            <div className="min-w-0 flex-1">{summary}</div>
            {isNarrow && settings && (
              <div className="-mr-4 shrink-0">
                <SettingsPanel title={strings.options}>{settings}</SettingsPanel>
              </div>
            )}
          </div>
          <div className="min-h-0 flex-1">{grid}</div>
          {isNarrow && (
            <BottomBar className="px-4 pt-1 md:px-6 md:pt-3">
              <div className="grid gap-1 md:flex md:items-center md:justify-between md:gap-4">
                <SelectionBar actions={selectionActions} />
                <div className="min-w-0 md:max-w-80 md:min-w-56 md:flex-1">{action}</div>
              </div>
            </BottomBar>
          )}
        </main>
        {!isNarrow && (
          <aside
            aria-label={strings.options}
            className="flex w-80 shrink-0 flex-col border-l border-border bg-surface"
          >
            <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain p-6">
              <SelectionBar actions={selectionActions} orientation="vertical" />
              {settings && <div className="grid gap-4 border-t border-border pt-6">{settings}</div>}
            </div>
            <div className="border-t border-border p-6">{action}</div>
          </aside>
        )}
      </div>
    </div>
  );
}
