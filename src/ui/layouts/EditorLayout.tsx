import { Minus, PanelLeft, PanelRight, Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { formatPercent } from "../lib/format";
import { useHasNoSidePanel, useIsCompact, useMediaQuery } from "../lib/useMediaQuery";
import { Button } from "../primitives/Button";
import { Dialog } from "../primitives/Dialog";
import { IconButton } from "../primitives/IconButton";
import { SkipLink } from "../shell/SkipLink";
import { useStrings } from "../uiContext";
import { BottomBar } from "./BottomBar";
import { EditorToolbar, type EditorTool } from "./EditorToolbar";

export interface EditorLayoutProps {
  /** A ToolHeader with the main action. */
  header: ReactNode;
  tools: readonly EditorTool[];
  activeTool: string;
  onToolChange: (id: string) => void;
  thumbnails: ReactNode;
  /** Controls of the selected object, titled by what it is. Null when nothing is selected. */
  properties: { title: string; content: ReactNode; onClose: () => void } | null;
  page: { current: number; count: number };
  zoom: { percent: number; onZoomIn: () => void; onZoomOut: () => void };
  /** The canvas. */
  children: ReactNode;
}

/** Frame of the editor screens. The canvas and its objects are supplied by the tool. */
export function EditorLayout({
  header,
  tools,
  activeTool,
  onToolChange,
  thumbnails,
  properties,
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
  const [isPagesOpen, setPagesOpen] = useState(false);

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
          {!isCompact && (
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
          <div className="flex h-12 shrink-0 items-center justify-center gap-4 border-t border-border bg-surface px-2">
            {isNarrow ? (
              <Button
                variant="quiet"
                aria-label={pageLabel}
                onPress={() => setPagesOpen(true)}
                className="font-normal tabular-nums"
              >
                {page.current} / {page.count}
              </Button>
            ) : (
              <span className="tabular-nums">
                {page.current} / {page.count}
              </span>
            )}
            {!isCompact && (
              <div role="group" aria-label={strings.editor.zoom} className="flex items-center">
                <IconButton label={strings.editor.zoomOut} icon={Minus} onPress={zoom.onZoomOut} />
                <span className="w-14 text-center tabular-nums">
                  {formatPercent(zoom.percent, strings.locale)}
                </span>
                <IconButton label={strings.editor.zoomIn} icon={Plus} onPress={zoom.onZoomIn} />
              </div>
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
              <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 md:px-6">
                {properties.content}
              </div>
            </section>
          )}
          {isCompact && <BottomBar className="px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">{toolbar}</BottomBar>}
        </main>
        {!isNarrow && hasProperties && (
          <aside
            aria-label={properties?.title ?? strings.editor.properties}
            className="w-70 shrink-0 overflow-y-auto overscroll-contain border-l border-border bg-surface p-4"
          >
            {properties && (
              <>
                <h2 className="mb-4 text-lg font-semibold">{properties.title}</h2>
                {properties.content}
              </>
            )}
          </aside>
        )}
      </div>
      {isNarrow && (
        <Dialog
          title={strings.editor.pages}
          isOpen={isPagesOpen}
          onOpenChange={setPagesOpen}
          kind="sheet"
        >
          {thumbnails}
        </Dialog>
      )}
    </div>
  );
}
