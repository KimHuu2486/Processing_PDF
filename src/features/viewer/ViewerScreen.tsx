import {
  ArrowRightToLine,
  ChevronLeft,
  ChevronRight,
  Info,
  Keyboard,
  Minus,
  PanelLeft,
  Plus,
  Printer,
  RotateCw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ClipboardEvent } from "react";

import { useAvailableTools } from "../../app/localOnly";
import { sendFilesTo } from "../../app/openFiles";
import { OpenFilesDialog } from "../../app/OpenFilesDialog";
import { useI18n } from "../../platform/i18n";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { formatPercent } from "../../ui/lib/format";
import { isTyping } from "../../ui/lib/isTyping";
import { useHasNoSidePanel, useIsCompact } from "../../ui/lib/useMediaQuery";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { IconButton } from "../../ui/primitives/IconButton";
import { Menu, type MenuSectionData } from "../../ui/primitives/Menu";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { SkipLink } from "../../ui/shell/SkipLink";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { useFullScreenMenu, useToolHeader } from "../shared/useToolHeader";
import { GoToPageDialog, LinkDialog, PrintDialog, ShortcutsDialog } from "./dialogs";
import type { ViewerMessages } from "./messages";
import { PageView } from "./PageView";
import { SearchBar } from "./SearchBar";
import { SidePanel } from "./SidePanel";
import tool from "./tool";
import { useDocumentView, type DocumentView } from "./useDocumentView";
import { usePrint } from "./usePrint";
import { useSelectedPages } from "./useSelectedPages";
import { useSettled } from "./useSettled";
import { useTextSearch, type TextSearch } from "./useTextSearch";
import { readOutline, resolveTarget, type LinkTarget, type OpenedPdf, type OutlineEntry, type PageLink } from "./viewerDocument";
import { visiblePages } from "./viewLayout";
import "./viewer.css";

/** The tool that shows document details. */
const DETAILS = 64;
const ZOOM_LEVELS = [50, 75, 100, 125, 150, 200, 400];
const SETTLE_MS = 150;

interface PagesProps {
  document: OpenedPdf["document"];
  view: DocumentView;
  search: TextSearch;
  onLink: (link: PageLink) => void;
}

/** The pages near the window, and those with selected text. */
function Pages({ document, view, search, onLink }: PagesProps) {
  const { layout, visible, scale, reveal } = view;
  const now = useMemo(
    () => ({ scale, window: { left: visible.left, top: visible.top, width: visible.width, height: visible.height } }),
    [scale, visible.left, visible.top, visible.width, visible.height],
  );
  const settled = useSettled(now, SETTLE_MS);
  const selected = useSelectedPages(view.root);
  const [first, last] = visiblePages(layout, visible.top, visible.height, visible.height / 2);
  const from = Math.min(first, selected?.[0] ?? first);
  const to = Math.max(last, selected?.[1] ?? last);
  const shown = Array.from({ length: to - from + 1 }, (_, offset) => from + offset).filter(
    (index) => (index >= first && index <= last) || (selected && index >= selected[0] && index <= selected[1]),
  );
  return (
    <div className="relative" style={{ width: layout.width, height: layout.height }}>
      {shown.map((index) => (
        <PageView
          key={index}
          document={document}
          index={index}
          box={layout.boxes[index]}
          scale={scale}
          rotation={view.rotation}
          settled={settled}
          isNear={index >= first && index <= last}
          matches={search.pages[index]}
          activeMatch={search.active?.page === index ? search.active.index : -1}
          onActiveShown={reveal}
          onLink={onLink}
        />
      ))}
    </div>
  );
}

/** Letters come out composed, although many files store the marks on their own. */
function copyText(event: ClipboardEvent) {
  const text = window.getSelection()?.toString();
  if (!text) return;
  event.preventDefault();
  event.clipboardData.setData("text/plain", text.replaceAll("\0", "").normalize("NFC"));
}

export function ViewerScreen({ opened, onOpenAnother }: { opened: OpenedPdf; onOpenAnother: () => void }) {
  const { document, file, pageCount } = opened;
  const { t } = useI18n<ViewerMessages>();
  const strings = useStrings();
  const isCompact = useIsCompact();
  const isNarrow = useHasNoSidePanel();
  const [attach, view] = useDocumentView(document);
  const search = useTextSearch(document, view.page);
  const printing = usePrint(document);
  const details = useAvailableTools().find(({ capabilities }) => capabilities.includes(DETAILS));
  const [hasPanel, setHasPanel] = useState(true);
  const [dialog, setDialog] = useState<"panel" | "goto" | "keys" | "next" | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [isLinkMissing, setLinkMissing] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [outline, setOutline] = useState<readonly OutlineEntry[] | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isCurrent = true;
    readOutline(document).then(
      (entries) => isCurrent && setOutline(entries),
      () => isCurrent && setOutline([]),
    );
    return () => {
      isCurrent = false;
    };
  }, [document]);

  const { focus, goTo } = view;
  // The arrow keys and Page Down scroll the document at once.
  useEffect(() => focus(), [focus]);

  const activePage = search.active?.page;
  const activeIndex = search.active?.index;
  const showActive = useEffectEvent((page: number) => {
    const [first, last] = visiblePages(view.layout, view.visible.top, view.visible.height, 0);
    // A page on the screen moves only as far as the match needs; PageView tells where it is.
    if (page < first || page > last) goTo({ page, y: null });
  });
  useEffect(() => {
    if (activePage !== undefined) showActive(activePage);
  }, [activePage, activeIndex]);

  function openSearch() {
    // A field that is not there yet takes the focus itself, before the next key.
    searchInput.current?.select();
    setSearchOpen(true);
  }
  function closeSearch() {
    setSearchOpen(false);
    search.setQuery("");
    focus();
  }

  async function follow({ target, address: web }: { target: LinkTarget | null; address: string | null }) {
    setLinkMissing(false);
    if (web) return setAddress(web);
    const place = target && (await resolveTarget(document, target, view.page));
    if (place) goTo(place);
    else setLinkMissing(true);
  }
  // Keeps its identity, so that scrolling does not render every page again.
  const latestFollow = useRef(follow);
  useEffect(() => {
    latestFollow.current = follow;
  });
  const onLink = useCallback(
    (link: PageLink) =>
      void latestFollow.current(
        link.kind === "web" ? { target: null, address: link.address } : { target: link.target, address: null },
      ),
    [],
  );

  const goToPage = (page: number) => goTo({ page: page - 1, y: null });

  function selectPageText() {
    const text = view.root()?.querySelector(`[data-page="${view.page}"] .viewer-text`);
    if (text) window.getSelection()?.selectAllChildren(text);
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented) return;
    // An open dialog has the keyboard for itself.
    if (dialog || address || printing.state.kind !== "idle") return;
    const actions: Record<string, () => void> = {
      f: openSearch,
      "+": () => view.zoomBy(1),
      "=": () => view.zoomBy(1),
      "-": () => view.zoomBy(-1),
      "0": () => view.fit("width"),
    };
    if (printing.isAvailable) actions.p = printing.print;
    if (!isTyping(event.target)) actions.a = selectPageText;
    const action = actions[event.key.toLowerCase()];
    if (!action || (event.shiftKey && event.key !== "+")) return;
    event.preventDefault();
    action();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const percent = Math.round(view.scale * 100);
  const fits: MenuSectionData["items"] = [
    { id: "width", label: t("viewer.zoom.width"), onAction: () => view.fit("width") },
    { id: "page", label: t("viewer.zoom.page"), onAction: () => view.fit("page") },
  ];
  const menu = useFullScreenMenu(
    [
      ...(isCompact
        ? [
            {
              id: "view",
              items: [...fits, { id: "rotate", label: t("viewer.rotate"), icon: RotateCw, onAction: view.rotate }],
            },
          ]
        : []),
      {
        id: "document",
        items: [
          ...(details
            ? [{ id: "details", label: t("viewer.details"), icon: Info, onAction: () => sendFilesTo(details.id, [file]) }]
            : []),
          { id: "next", label: t("core.result.next"), icon: ArrowRightToLine, onAction: () => setDialog("next") },
          ...(isCompact
            ? []
            : [{ id: "keys", label: t("viewer.keys"), icon: Keyboard, onAction: () => setDialog("keys") }]),
        ],
      },
    ],
    onOpenAnother,
  );

  const panel = (
    <SidePanel
      document={document}
      outline={outline}
      page={view.page + 1}
      onPage={(page) => {
        setDialog(null);
        goToPage(page);
      }}
      onBookmark={(entry) => {
        setDialog(null);
        void follow(entry);
      }}
    />
  );
  const panelButton = (
    <IconButton
      label={t("viewer.panel")}
      icon={PanelLeft}
      isPressed={isNarrow ? undefined : hasPanel}
      onPress={() => (isNarrow ? setDialog("panel") : setHasPanel(!hasPanel))}
    />
  );
  const searchButton = (
    <IconButton
      label={t("viewer.find")}
      icon={Search}
      isPressed={isSearchOpen}
      onPress={isSearchOpen ? closeSearch : openSearch}
    />
  );
  const pageButton = (
    <Button
      variant="quiet"
      aria-label={t("viewer.goto.open", { page: view.page + 1, count: pageCount })}
      onPress={() => setDialog("goto")}
      className="px-2 font-normal whitespace-nowrap tabular-nums"
    >
      {view.page + 1} / {pageCount}
    </Button>
  );
  const zoomOut = <IconButton label={strings.editor.zoomOut} icon={Minus} onPress={() => view.zoomBy(-1)} />;
  const zoomIn = <IconButton label={strings.editor.zoomIn} icon={Plus} onPress={() => view.zoomBy(1)} />;

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <CaughtDrops />
      <SkipLink />
      <ToolHeader
        {...useToolHeader(tool)}
        documentName={file.name}
        menu={menu}
        action={
          printing.isAvailable && (
            <Button icon={Printer} onPress={printing.print}>
              {t("viewer.print")}
            </Button>
          )
        }
      />
      <div className="flex min-h-0 flex-1">
        {!isNarrow && hasPanel && (
          <aside
            aria-label={t("viewer.panel")}
            className="w-64 shrink-0 overflow-y-auto overscroll-contain border-r border-border bg-surface p-3"
          >
            {panel}
          </aside>
        )}
        <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          {!isCompact && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-2 py-1">
              <div className="flex items-center gap-1">
                {panelButton}
                {searchButton}
              </div>
              <div className="flex items-center">
                <IconButton
                  label={strings.editor.previousPage}
                  icon={ChevronLeft}
                  isDisabled={view.page === 0}
                  onPress={() => goToPage(view.page)}
                />
                {pageButton}
                <IconButton
                  label={strings.editor.nextPage}
                  icon={ChevronRight}
                  isDisabled={view.page >= pageCount - 1}
                  onPress={() => goToPage(view.page + 2)}
                />
              </div>
              <div className="flex items-center">
                {zoomOut}
                <Menu
                  title={strings.editor.zoom}
                  sections={[
                    { id: "fit", items: fits },
                    {
                      id: "levels",
                      items: ZOOM_LEVELS.map((level) => ({
                        id: String(level),
                        label: formatPercent(level, strings.locale),
                        onAction: () => view.zoomTo(level / 100),
                      })),
                    },
                  ]}
                  trigger={
                    <Button
                      variant="quiet"
                      aria-label={t("viewer.zoom.level", { percent: formatPercent(percent, strings.locale) })}
                      className="w-18 px-1 font-normal tabular-nums"
                    >
                      {formatPercent(percent, strings.locale)}
                    </Button>
                  }
                />
                {zoomIn}
                <IconButton label={t("viewer.rotate")} icon={RotateCw} onPress={view.rotate} />
              </div>
            </div>
          )}
          {isSearchOpen && (
            <SearchBar search={search} pageCount={pageCount} onClose={closeSearch} inputRef={searchInput} />
          )}
          {isLinkMissing && (
            <StatusLine
              tone="warning"
              text={t("viewer.link.missing")}
              action={{ label: strings.close, onAction: () => setLinkMissing(false) }}
              className="shrink-0 border-b border-border bg-surface px-4"
            />
          )}
          <div
            ref={attach}
            role="region"
            aria-label={t("viewer.document", { page: view.page + 1, count: pageCount })}
            // Lets the keyboard scroll the document.
            tabIndex={0}
            onScroll={view.onScroll}
            onCopy={copyText}
            // Pinching zooms the document here, and the whole page everywhere else.
            className="min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain bg-sunken focus-visible:-outline-offset-2"
          >
            {view.isReady && <Pages document={document} view={view} search={search} onLink={onLink} />}
          </div>
          {isCompact && (
            <div className="flex shrink-0 items-center justify-between border-t border-border bg-surface px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
              {panelButton}
              {searchButton}
              {pageButton}
              {zoomOut}
              {zoomIn}
            </div>
          )}
        </main>
      </div>
      {isNarrow && (
        <Dialog
          title={t("viewer.panel")}
          isOpen={dialog === "panel"}
          onOpenChange={() => setDialog(null)}
          kind="sheet"
        >
          {panel}
        </Dialog>
      )}
      <GoToPageDialog
        isOpen={dialog === "goto"}
        onClose={() => setDialog(null)}
        pageCount={pageCount}
        onPage={goToPage}
      />
      <ShortcutsDialog isOpen={dialog === "keys"} onClose={() => setDialog(null)} />
      <LinkDialog address={address} onClose={() => setAddress(null)} />
      <PrintDialog printing={printing} pageCount={pageCount} />
      <OpenFilesDialog
        files={dialog === "next" ? [file] : []}
        exclude={tool.id}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}
