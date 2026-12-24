import { Check } from "lucide-react";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import { cn } from "../../lib/cn";
import { useElementSize } from "../lib/useElementSize";
import { useStrings } from "../uiContext";
import { PageFrame } from "./PageFrame";
import {
  dropSlot,
  gridLayout,
  gridPadding,
  moveBlock,
  rangeBetween,
  visibleRows,
  type GridLayout,
} from "./pageGridMath";
import { usePageDrag } from "./usePageDrag";

const VIRTUAL_ABOVE = 50;
const PREVIEW_WIDTH = 72;

export interface GridPage {
  id: string;
  /** Page number in the source file. Shown when it differs from the current position. */
  original?: number;
  /** Width divided by height, unrotated. A4 portrait when left out. */
  aspect?: number;
  /** Extra clockwise turn in degrees. */
  rotation?: number;
  /** A word about the page, such as "blank". Shown under it and part of its name. */
  note?: string;
}

export interface PageGridProps<P extends GridPage = GridPage> {
  pages: readonly P[];
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: ReadonlySet<string>) => void;
  /** Draws the unrotated page. The content fills a box of the given size. */
  renderPage: (page: P, size: { width: number; height: number }) => ReactNode;
  /**
   * Moves pages before the item now at `index`, as `moveBlock` does. Leave out for grids that
   * only select.
   */
  onMove?: (ids: readonly string[], index: number) => void;
  onDelete?: (ids: readonly string[]) => void;
  onRotate?: (ids: readonly string[]) => void;
  className?: string;
}

interface TileProps<P extends GridPage> {
  page: P;
  index: number;
  count: number;
  layout: GridLayout;
  isSelected: boolean;
  isTabStop: boolean;
  isDragged: boolean;
  renderPage: PageGridProps<P>["renderPage"];
}

function PageTile<P extends GridPage>({
  page,
  index,
  count,
  layout,
  isSelected,
  isTabStop,
  isDragged,
  renderPage,
}: TileProps<P>) {
  const strings = useStrings();
  const position = index + 1;
  const original = page.original !== undefined && page.original !== position ? page.original : undefined;
  return (
    <div
      role="option"
      data-page-id={page.id}
      aria-label={[strings.pages.page(position, count, original), page.note].filter(Boolean).join(", ")}
      aria-selected={isSelected}
      aria-setsize={count}
      aria-posinset={position}
      tabIndex={isTabStop ? 0 : -1}
      className={cn(
        "absolute flex cursor-pointer flex-col items-center rounded-md select-none [-webkit-touch-callout:none]",
        isDragged && "opacity-40",
      )}
      style={{
        width: layout.tileWidth,
        height: layout.tileHeight,
        left: (index % layout.columns) * (layout.tileWidth + layout.gap),
        top: Math.floor(index / layout.columns) * layout.rowHeight,
      }}
    >
      <span
        className="flex w-full items-center justify-center"
        style={{ height: layout.pageHeight }}
      >
        <PageFrame
          boxWidth={layout.tileWidth}
          boxHeight={layout.pageHeight}
          aspect={page.aspect}
          rotation={page.rotation}
          className={cn(isSelected && "ring-3 ring-select")}
        >
          {renderPage(page, { width: layout.tileWidth, height: layout.pageHeight })}
        </PageFrame>
      </span>
      <span
        aria-hidden
        className={cn(
          "absolute top-1.5 left-1.5 flex size-6 items-center justify-center rounded-sm bg-select text-on-select",
          !isSelected && "hidden",
        )}
      >
        <Check size={16} strokeWidth={2.5} />
      </span>
      <span aria-hidden className="text-xs leading-[18px] text-text-2 tabular-nums">
        {position}
      </span>
      {(page.note ?? original) !== undefined && (
        <span aria-hidden className="text-xs leading-[18px] text-text-3 tabular-nums">
          {page.note ?? strings.pages.original(original!)}
        </span>
      )}
    </div>
  );
}

export function PageGrid<P extends GridPage>({
  pages,
  selected,
  onSelectedChange,
  renderPage,
  onMove,
  onDelete,
  onRotate,
  className,
}: PageGridProps<P>) {
  const strings = useStrings();
  const helpId = useId();
  const scroller = useRef<HTMLDivElement | null>(null);
  const [measure, size] = useElementSize();
  const [scrollTop, setScrollTop] = useState(0);
  const [focused, setFocused] = useState<{ id: string; index: number }>({ id: "", index: 0 });
  const [announcement, setAnnouncement] = useState("");
  const wantsFocus = useRef(false);
  const hadFocus = useRef(false);
  const range = useRef<{ anchor: string; base: ReadonlySet<string>; result: ReadonlySet<string> }>(null);

  const count = pages.length;
  const padding = gridPadding(size.width);
  const layout = gridLayout(size.width - padding * 2, onMove !== undefined);
  const rowCount = Math.ceil(count / layout.columns);
  const foundIndex = pages.findIndex((page) => page.id === focused.id);
  const focusIndex = foundIndex >= 0 ? foundIndex : Math.max(0, Math.min(focused.index, count - 1));

  const setScroller = useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element;
      return measure(element);
    },
    [measure],
  );

  // Put focus back on a tile after a keyboard move, a jump, or when the focused page was removed.
  useLayoutEffect(() => {
    const isLost = hadFocus.current && document.activeElement === document.body;
    if (!wantsFocus.current && !isLost) return;
    wantsFocus.current = false;
    const id = pages[focusIndex]?.id;
    const element = id && scroller.current?.querySelector<HTMLElement>(`[data-page-id="${CSS.escape(id)}"]`);
    if (element) element.focus({ preventScroll: true });
  }, [pages, focusIndex]);

  const showRow = (index: number) => {
    const element = scroller.current;
    if (!element) return;
    const top = padding + Math.floor(index / layout.columns) * layout.rowHeight;
    const bottom = top + layout.tileHeight;
    if (top - 8 < element.scrollTop) element.scrollTop = Math.max(0, top - padding);
    else if (bottom + 8 > element.scrollTop + size.height) {
      element.scrollTop = bottom + padding - size.height;
    }
  };

  const focusPage = (index: number) => {
    const page = pages[index];
    if (!page) return;
    wantsFocus.current = true;
    setFocused({ id: page.id, index });
    showRow(index);
  };

  const select = (next: ReadonlySet<string>) => {
    if (range.current) range.current.result = next;
    onSelectedChange(next);
  };

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    range.current = { anchor: id, base: next, result: next };
    onSelectedChange(next);
  };

  /** Extends from the last toggled page, or from `from` when the selection changed elsewhere. */
  const extendTo = (id: string, from: string) => {
    if (!range.current || range.current.result !== selected) {
      range.current = { anchor: range.current?.anchor ?? from, base: selected, result: selected };
    }
    const { anchor, base } = range.current;
    const next = new Set([...base, ...rangeBetween(pages.map((page) => page.id), anchor, id)]);
    select(next);
    setAnnouncement(strings.pages.selected(next.size));
  };

  /** Commands act on the selection, or on the focused page when nothing is selected. */
  const commandIds = () => {
    const ids = pages.filter((page) => selected.has(page.id)).map((page) => page.id);
    const page = pages[focusIndex];
    return ids.length > 0 || !page ? ids : [page.id];
  };

  const move = (ids: readonly string[], index: number) => {
    const target = Math.max(0, Math.min(count, index));
    const next = moveBlock(pages, new Set(ids), target);
    if (!onMove || next.every((page, at) => page.id === pages[at]?.id)) return;
    onMove(ids, target);
    setAnnouncement(
      strings.pages.moved(ids.length, next.findIndex((page) => page.id === ids[0]) + 1),
    );
  };

  const { drag, onPointerDown, isDragClick } = usePageDrag({
    isEnabled: onMove !== undefined,
    scroller: () => scroller.current,
    idsFor: (id) =>
      selected.has(id)
        ? pages.filter((page) => selected.has(page.id)).map((page) => page.id)
        : [id],
    onDrop: ({ ids, x, y }) => {
      const slot = slotAt(x, y);
      if (slot) move(ids, slot.index);
    },
  });

  const slotAt = (x: number, y: number) => {
    const element = scroller.current;
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return dropSlot(
      { x: x - rect.left - padding, y: y - rect.top - padding + element.scrollTop },
      layout,
      count,
    );
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const page = pages[focusIndex];
    if (!page) return;
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -layout.columns,
      ArrowDown: layout.columns,
    };
    const step = steps[event.key];
    const isCommand = event.ctrlKey || event.metaKey;

    if (step !== undefined && event.altKey) {
      // Also stops Alt+Left from leaving the page.
      event.preventDefault();
      const ids = commandIds();
      const places = ids.map((id) => pages.findIndex((item) => item.id === id));
      wantsFocus.current = true;
      move(ids, step < 0 ? Math.min(...places) + step : Math.max(...places) + step + 1);
    } else if ((step !== undefined || event.key === "Home" || event.key === "End") && !isCommand) {
      event.preventDefault();
      let next = event.key === "Home" ? 0 : event.key === "End" ? count - 1 : focusIndex + step!;
      const isLastRow = Math.floor(focusIndex / layout.columns) === rowCount - 1;
      if (next >= count) next = isLastRow ? focusIndex : count - 1;
      if (next < 0) next = focusIndex;
      if (event.shiftKey) extendTo(pages[next]!.id, page.id);
      focusPage(next);
    } else if (event.key === " ") {
      event.preventDefault();
      if (event.shiftKey) extendTo(page.id, page.id);
      else toggle(page.id);
    } else if (isCommand && event.key.toLowerCase() === "a") {
      event.preventDefault();
      select(new Set(pages.map((item) => item.id)));
      setAnnouncement(strings.pages.selected(count));
    } else if (event.key === "Escape" && selected.size > 0) {
      event.stopPropagation();
      range.current = null;
      onSelectedChange(new Set());
    } else if ((event.key === "Delete" || event.key === "Backspace") && onDelete) {
      event.preventDefault();
      onDelete(commandIds());
    } else if (event.key.toLowerCase() === "r" && !isCommand && !event.altKey && onRotate) {
      onRotate(commandIds());
    }
  };

  const pageOf = (target: EventTarget) => {
    const id = (target as Element).closest<HTMLElement>("[data-page-id]")?.dataset.pageId;
    const index = pages.findIndex((page) => page.id === id);
    return index < 0 ? null : { index, id: pages[index]!.id };
  };

  const onClick = (event: MouseEvent) => {
    const page = pageOf(event.target);
    if (isDragClick() || !page) return;
    setFocused(page);
    if (event.shiftKey) extendTo(page.id, page.id);
    else toggle(page.id);
  };

  let indexes = pages.map((_, index) => index);
  if (count > VIRTUAL_ABOVE) {
    const [start, end] = visibleRows({
      scrollTop,
      height: size.height,
      rowHeight: layout.rowHeight,
      rowCount,
    });
    indexes = indexes.slice(start * layout.columns, end * layout.columns);
    // The focused page stays in the DOM, so focus survives scrolling away from it.
    if (!indexes.includes(focusIndex)) indexes.push(focusIndex);
    indexes.sort((a, b) => a - b);
  }

  const dragged = new Set(drag?.ids);
  const preview = drag && pages.find((page) => page.id === drag.ids[0]);

  return (
    <div className={cn("relative h-full min-h-0", className)}>
      <div
        ref={setScroller}
        role="listbox"
        aria-multiselectable
        aria-label={strings.pages.label}
        aria-describedby={helpId}
        onScroll={(event) => {
          // Rounded to rows, so scrolling renders only when the set of tiles changes.
          const top = event.currentTarget.scrollTop;
          setScrollTop(Math.floor(top / layout.rowHeight) * layout.rowHeight);
        }}
        onKeyDown={onKeyDown}
        onClick={onClick}
        onPointerDown={(event) => {
          const page = pageOf(event.target);
          if (page) onPointerDown(event, page.id);
        }}
        onFocus={(event) => {
          hadFocus.current = true;
          const page = pageOf(event.target);
          if (page && page.id !== focused.id) setFocused(page);
        }}
        onBlur={(event) => {
          hadFocus.current = !event.target.isConnected;
        }}
        className={cn(
          "h-full overflow-y-auto overscroll-contain bg-sunken outline-none",
          drag && "cursor-grabbing",
        )}
        style={{ padding }}
      >
        <div
          role="presentation"
          className="relative"
          style={{ height: Math.max(0, rowCount * layout.rowHeight - layout.gap) }}
        >
          {indexes.map((index) => {
            const page = pages[index];
            return (
              page && (
                <PageTile
                  key={page.id}
                  page={page}
                  index={index}
                  count={count}
                  layout={layout}
                  isSelected={selected.has(page.id)}
                  isTabStop={index === focusIndex}
                  isDragged={dragged.has(page.id)}
                  renderPage={renderPage}
                />
              )
            );
          })}
          {drag?.hasMoved && <DropMarker drag={drag} slotAt={slotAt} layout={layout} />}
        </div>
      </div>
      {drag && preview && (
        <div
          data-testid="page-drag-preview"
          className="pointer-events-none fixed top-0 left-0 z-50 flex flex-col items-center gap-1 rounded-md bg-surface p-2 text-text shadow-overlay"
          style={{ transform: `translate(${drag.x + 12}px, ${drag.y + 12}px)` }}
        >
          <PageFrame
            boxWidth={PREVIEW_WIDTH}
            boxHeight={PREVIEW_WIDTH * 1.4}
            aspect={preview.aspect}
            rotation={preview.rotation}
          >
            {renderPage(preview, { width: PREVIEW_WIDTH, height: PREVIEW_WIDTH * 1.4 })}
          </PageFrame>
          <span className="text-sm font-semibold">{strings.pages.dragging(drag.ids.length)}</span>
        </div>
      )}
      <p id={helpId} hidden>
        {onMove ? strings.pages.instructions : strings.pages.selectInstructions}
      </p>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

function DropMarker({
  drag,
  slotAt,
  layout,
}: {
  drag: { x: number; y: number };
  slotAt: (x: number, y: number) => { row: number; column: number } | null;
  layout: GridLayout;
}) {
  const marker = useRef<HTMLDivElement>(null);
  // Positioned after layout, because it depends on the current scroll offset.
  useLayoutEffect(() => {
    const slot = slotAt(drag.x, drag.y);
    if (!slot || !marker.current) return;
    const left = slot.column * (layout.tileWidth + layout.gap) - layout.gap / 2 - 1.5;
    marker.current.style.transform = `translate(${left}px, ${slot.row * layout.rowHeight}px)`;
  });
  return (
    <div
      ref={marker}
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 z-10 w-[3px] rounded-sm bg-select"
      style={{ height: layout.pageHeight }}
    />
  );
}
