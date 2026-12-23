import { ChevronLeft, ChevronRight, Minus, PanelLeft, PanelRight, Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { cn } from "../../lib/cn";
import { formatPercent } from "../lib/format";
import { useHasNoSidePanel, useIsCompact, useMediaQuery } from "../lib/useMediaQuery";
import { Button } from "../primitives/Button";
import { Dialog } from "../primitives/Dialog";
import { IconButton } from "../primitives/IconButton";
import { SettingsForm, SettingsPanel } from "../primitives/SettingsPanel";
import { SkipLink } from "../shell/SkipLink";
import { useStrings } from "../uiContext";
import { BottomBar } from "./BottomBar";
import { EditorToolbar, type EditorTool } from "./EditorToolbar";

export interface EditorLayoutProps {
  /** A ToolHeader. It has the main action, unless `action` is given. */
  header: ReactNode;
  /** Leave out for a tool with a single way of working, such as crop. */
  tools?: readonly EditorTool[];
  activeTool?: string;
  onToolChange?: (id: string) => void;
  thumbnails: ReactNode;
  /** Controls of the selected object, titled by what it is. Null when nothing is selected. */
  properties?: { title: string; content: ReactNode; onClose: () => void } | null;
  /** Settings of the whole document: a side panel, or a sheet behind a button on narrow screens. */
  settings?: { title: string; content: ReactNode };
  /** An ActionBar, always in view. */
  action?: ReactNode;
  /** With `onChange` the page number gets previous and next buttons. */
  page: { current: number; count: number; onChange?: (page: number) => void };
  zoom: { percent: number; onZoomIn: () => void; onZoomOut: () => void };
  /** The canvas. */
  children: ReactNode;
}

/** Frame of the editor screens. The canvas and its objects are supplied by the tool. */
export function EditorLayout({
  header,
  tools = [],
  activeTool = "",
  onToolChange = () => undefined,
  thumbnails,
  properties = null,
  settings,
  action,
  page,
  zoom,
  children,
}: EditorLayoutProps) {
  const strings = useStrings();
  const isCompact = useIsCompact();
  const isNarrow = useHasNoSidePanel();
  // Both side panels are open but leave little room for the tools between them.
  const isTight = useMediaQuery("(max-width: 1279.98px)") && !isNarrow;
  const [hasPages, setHasPages] = useState(true);
  const [hasProperties, setHasProperties] = useState(true);
  // The page that was shown when the sheet opened: choosing another one closes it.
  const [pagesOpenedAt, setPagesOpenedAt] = useState<number | null>(null);
  const hasToolbar = tools.length > 0;
  const panel = properties ?? settings;

  const toolbar = (
    <EditorToolbar
      tools={tools}
      activeTool={activeTool}
      onToolChange={onToolChange}
      isStacked={isTight}
      isCompact={isCompact}
    />
  );
  const pageLabel = strings.editor.pageOf(page.current, page.count);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <SkipLink />
      {header}
      <div className="flex min-h-0 flex-1">
        {!isNarrow && hasPages && (
          <aside
            aria-label={strings.editor.pages}
            className="w-30 shrink-0 overflow-y-auto overscroll-contain border-r border-border bg-surface p-3"
          >
            {thumbnails}
          </aside>
        )}
        <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          {!isCompact && hasToolbar && (
            <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-2 py-1">
              {!isNarrow && (
                <Button
                  variant="quiet"
                  icon={PanelLeft}
                  aria-expanded={hasPages}
                  onPress={() => setHasPages(!hasPages)}
                  aria-label={strings.editor.pages}
                  className="px-3 font-normal"
                >
                  {isTight ? null : strings.editor.pages}
                </Button>
              )}
              <div className="flex min-w-0 flex-1 lg:justify-center">{toolbar}</div>
              {!isNarrow && (
                <Button
                  variant="quiet"
                  icon={PanelRight}
                  aria-expanded={hasProperties}
                  onPress={() => setHasProperties(!hasProperties)}
                  aria-label={strings.editor.properties}
                  className="px-3 font-normal"
                >
                  {isTight ? null : strings.editor.properties}
                </Button>
              )}
            </div>
          )}
          <div
            role="region"
            aria-label={pageLabel}
            // Lets the keyboard scroll the page when the canvas has nothing focusable.
            tabIndex={0}
            className="min-h-0 flex-1 overflow-auto overscroll-contain bg-sunken focus-visible:-outline-offset-2"
          >
            {children}
          </div>
          <div className="flex h-12 shrink-0 items-center justify-center gap-1 border-t border-border bg-surface px-2 md:gap-4">
            <div className="flex items-center">
            {page.onChange && (
              <IconButton
                label={strings.editor.previousPage}
                icon={ChevronLeft}
                isDisabled={page.current <= 1}
                onPress={() => page.onChange?.(page.current - 1)}
              />
            )}
            {isNarrow ? (
              <Button
                variant="quiet"
                aria-label={pageLabel}
                onPress={() => setPagesOpenedAt(page.current)}
                className="font-normal tabular-nums"
              >
                {page.current} / {page.count}
              </Button>
            ) : (
              <span className="px-2 tabular-nums">
                {page.current} / {page.count}
              </span>
            )}
            {page.onChange && (
              <IconButton
                label={strings.editor.nextPage}
                icon={ChevronRight}
                isDisabled={page.current >= page.count}
                onPress={() => page.onChange?.(page.current + 1)}
              />
            )}
            </div>
            {!isCompact && (
              <div role="group" aria-label={strings.editor.zoom} className="flex items-center">
                <IconButton label={strings.editor.zoomOut} icon={Minus} onPress={zoom.onZoomOut} />
                <span className="w-14 text-center tabular-nums">
                  {formatPercent(zoom.percent, strings.locale)}
                </span>
                <IconButton label={strings.editor.zoomIn} icon={Plus} onPress={zoom.onZoomIn} />
              </div>
            )}
            {isNarrow && settings && (
              <SettingsPanel title={settings.title}>{settings.content}</SettingsPanel>
            )}
          </div>
          {isNarrow && properties && (
            // Not modal: the canvas above stays usable.
            <section
              aria-label={properties.title}
              className="z-10 flex max-h-[40dvh] shrink-0 flex-col rounded-t-lg border-t border-border bg-surface shadow-overlay"
            >
              <div className="flex shrink-0 items-center gap-2 pr-2 pl-4 md:pl-6">
                <h2 className="min-w-0 flex-1 text-lg font-semibold">{properties.title}</h2>
                <IconButton label={strings.close} icon={X} onPress={properties.onClose} />
              </div>
              {/* `relative` keeps the hidden inputs of checkboxes from making the whole screen scroll. */}
              <div className="relative min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 md:px-6">
                <SettingsForm>{properties.content}</SettingsForm>
              </div>
            </section>
          )}
          {isNarrow && action && <BottomBar className="px-4 md:px-6">{action}</BottomBar>}
          {isCompact && hasToolbar && <BottomBar className="px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">{toolbar}</BottomBar>}
        </main>
        {!isNarrow && hasProperties && (
          <aside
            aria-label={panel?.title ?? strings.editor.properties}
            className={cn(
              "flex shrink-0 flex-col border-l border-border bg-surface",
              // The action area needs the room that the grid screens give it.
              action ? "w-80" : "w-70",
            )}
          >
            <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              {panel && (
                <>
                  <h2 className="mb-4 text-lg font-semibold">{panel.title}</h2>
                  <SettingsForm>{panel.content}</SettingsForm>
                </>
              )}
            </div>
            {action && <div className="border-t border-border p-4">{action}</div>}
          </aside>
        )}
      </div>
      {isNarrow && (
        <Dialog
          title={strings.editor.pages}
          isOpen={pagesOpenedAt === page.current}
          onOpenChange={() => setPagesOpenedAt(null)}
          kind="sheet"
        >
          {thumbnails}
        </Dialog>
      )}
    </div>
  );
}
