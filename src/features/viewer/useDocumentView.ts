import type { PDFDocumentProxy } from "pdfjs-dist";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { Place } from "./viewerDocument";
import { readPageSizes, turnShare } from "./viewerDocument";
import {
  anchorAt,
  currentPage,
  fitScale,
  layoutPages,
  limitScale,
  nextZoom,
  PAGE_GAP,
  pointOf,
  type Anchor,
  type Box,
  type DocumentLayout,
  type FitMode,
  type Region,
  type Size,
} from "./viewLayout";

/** Where there is no layout engine. */
const FALLBACK: Size = { width: 360, height: 640 };
const SIZE_BATCH = 100;
const WHEEL_LINE = 16;

/** `page` is the page that the window was fitted to. */
type Zoom = { readonly fit: FitMode; readonly page: number } | { readonly scale: number };
/** A spot of the document and where in the window it is. */
interface Position {
  readonly anchor: Anchor;
  readonly x: number;
  readonly y: number;
  /** Centre the page, or show its left edge when it is wider than the window. */
  readonly isPageStart?: boolean;
  /** The browser is already there. */
  readonly isScrolled?: boolean;
}

const START: Position = { anchor: { page: 0, x: 0, y: 0 }, isPageStart: true, x: 0, y: PAGE_GAP };

const between = (value: number, max: number) => Math.min(Math.max(0, max), Math.max(0, value));

/** The visible part of the document for a position. */
function windowAt(layout: DocumentLayout, { anchor, x, y, isPageStart }: Position, view: Size): Box {
  if (layout.boxes.length === 0) return { left: 0, top: 0, ...view };
  const point = pointOf(layout, anchor);
  const { left, width } = layout.boxes[anchor.page];
  const start = width > view.width ? left - PAGE_GAP / 2 : left + (width - view.width) / 2;
  return {
    left: between(isPageStart ? start : point.x - x, layout.width - view.width),
    top: between(point.y - y, layout.height - view.height),
    ...view,
  };
}

/** Returns the ref of the scrolling element and the state of the view: sizes, zoom, rotation and scroll position, which gestures and the functions below change. */
export function useDocumentView(document: PDFDocumentProxy) {
  const element = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<Size | null>(null);
  const [sizes, setSizes] = useState<readonly Size[]>([]);
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState<Zoom>({ fit: "start", page: 0 });
  const [position, setPosition] = useState<Position>(START);

  useEffect(() => {
    let isCurrent = true;
    const count = document.numPages;
    void (async () => {
      // Every page counts as large as the first one until its own size is known.
      const [first] = await readPageSizes(document, 1, 1).catch(() => [{ width: 595, height: 842 }]);
      let known: readonly Size[] = Array.from({ length: count }, () => first);
      if (isCurrent) setSizes(known);
      for (let from = 2; from <= count && isCurrent; from += SIZE_BATCH) {
        const batch = await readPageSizes(document, from, Math.min(count, from + SIZE_BATCH - 1)).catch(() => []);
        if (batch.every(({ width, height }) => width === first.width && height === first.height)) continue;
        known = [...known.slice(0, from - 1), ...batch, ...known.slice(from - 1 + batch.length)];
        if (isCurrent) setSizes(known);
      }
    })();
    return () => {
      isCurrent = false;
    };
  }, [document]);

  const shown = view ?? FALLBACK;
  const scale =
    sizes.length === 0
      ? 1
      : limitScale("scale" in zoom ? zoom.scale : fitScale(zoom.fit, sizes[zoom.page], rotation, shown), sizes);
  const layout = useMemo(
    () => layoutPages(sizes, { scale, rotation, viewportWidth: shown.width }),
    [sizes, scale, rotation, shown.width],
  );
  const visible = windowAt(layout, position, shown);
  const page = layout.boxes.length === 0 ? 0 : currentPage(layout, visible.top, visible.height);

  // What the listeners below work with: the state on the screen, not that of the last event.
  const latest = useRef({ layout, scale });
  useLayoutEffect(() => {
    const isMoved = latest.current.layout !== layout;
    latest.current = { layout, scale };
    const scroller = element.current;
    // Writing the position while the user scrolls would stop the movement.
    if (!scroller || (position.isScrolled && !isMoved)) return;
    if (Math.abs(scroller.scrollTop - visible.top) >= 1) scroller.scrollTop = visible.top;
    if (Math.abs(scroller.scrollLeft - visible.left) >= 1) scroller.scrollLeft = visible.left;
    // `visible` follows from these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, scale, position]);

  /** The spot at a point of the window, by default its middle, or the first line at the very top. */
  const positionAt = useCallback((at?: { x: number; y: number }): Position => {
    const scroller = element.current;
    const { layout } = latest.current;
    if (!scroller || layout.boxes.length === 0) return START;
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = scroller;
    const x = at?.x ?? clientWidth / 2;
    if (!at && scrollTop <= 1) {
      return { anchor: { ...anchorAt(layout, scrollLeft + x, 0), y: 0 }, x, y: PAGE_GAP };
    }
    const y = at?.y ?? clientHeight / 2;
    return { anchor: anchorAt(layout, scrollLeft + x, scrollTop + y), x, y };
  }, []);

  const zoomTo = useCallback(
    (next: number, at?: { x: number; y: number }) => {
      // Several events can come before the next draw; each one starts from the last.
      latest.current.scale = limitScale(next, sizes);
      setPosition(positionAt(at));
      setZoom({ scale: latest.current.scale });
    },
    [positionAt, sizes],
  );

  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const amount = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * WHEEL_LINE;
    const area = element.current!.getBoundingClientRect();
    const at = { x: event.clientX - area.left, y: event.clientY - area.top };
    zoomTo(latest.current.scale * Math.exp(-Math.max(-60, Math.min(60, amount)) / 300), at);
  });

  const pinch = useRef<{ distance: number; scale: number; anchor: Anchor } | null>(null);
  const onTouch = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length !== 2) {
      pinch.current = null;
      return;
    }
    if (event.cancelable) event.preventDefault();
    const area = element.current!.getBoundingClientRect();
    const [a, b] = event.touches;
    const distance = Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
    const at = { x: (a.clientX + b.clientX) / 2 - area.left, y: (a.clientY + b.clientY) / 2 - area.top };
    if (!pinch.current) {
      pinch.current = { distance, scale: latest.current.scale, anchor: positionAt(at).anchor };
      return;
    }
    const next = limitScale((pinch.current.scale * distance) / pinch.current.distance, sizes);
    latest.current.scale = next;
    setZoom({ scale: next });
    // The spot under the fingers moves with them.
    setPosition({ anchor: pinch.current.anchor, ...at });
  });

  const attach = useCallback((scroller: HTMLDivElement | null) => {
    if (!scroller) return;
    element.current = scroller;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = scroller;
      if (width > 0) setView((old) => (old?.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(scroller);
    return () => {
      observer?.disconnect();
      element.current = null;
    };
  }, []);

  // Not through React, which registers these events as passive.
  useEffect(() => {
    const scroller = element.current;
    if (!scroller) return;
    const wheel = (event: WheelEvent) => onWheel(event);
    const touch = (event: TouchEvent) => onTouch(event);
    const touches = ["touchstart", "touchmove", "touchend", "touchcancel"] as const;
    scroller.addEventListener("wheel", wheel, { passive: false });
    touches.forEach((name) => scroller.addEventListener(name, touch, { passive: false }));
    return () => {
      scroller.removeEventListener("wheel", wheel);
      touches.forEach((name) => scroller.removeEventListener(name, touch));
    };
  }, []);

  /** Shows a place of a page that is not turned by the view. */
  const goTo = useCallback(
    ({ page, y }: Place) => {
      const turnedY = y === null ? 0 : turnShare({ x: 0, y }, rotation).y;
      setPosition({
        anchor: { page, x: 0, y: rotation % 180 === 0 ? turnedY : 0 },
        isPageStart: true,
        x: 0,
        y: PAGE_GAP / 2,
      });
    },
    [rotation],
  );

  /** Brings an area of a page, in shares of what is shown, into the window if it is outside. */
  const reveal = useCallback((page: number, area: Region) => {
    const scroller = element.current;
    if (!scroller) return;
    const { layout } = latest.current;
    const start = pointOf(layout, { page, x: area.x, y: area.y });
    const end = pointOf(layout, { page, x: area.x + area.width, y: area.y + area.height });
    const { scrollLeft, scrollTop, clientWidth, clientHeight } = scroller;
    const isInside =
      start.x >= scrollLeft &&
      end.x <= scrollLeft + clientWidth &&
      start.y >= scrollTop &&
      end.y <= scrollTop + clientHeight;
    const middle = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
    if (!isInside) setPosition({ anchor: { page, ...middle }, x: clientWidth / 2, y: clientHeight / 2 });
  }, []);

  const root = useCallback(() => element.current, []);
  const focus = useCallback(() => element.current?.focus({ preventScroll: true }), []);

  const state = {
    root,
    focus,
    onScroll: () => setPosition({ ...positionAt(), isScrolled: true }),
    layout,
    scale,
    rotation,
    visible,
    page,
    isReady: view !== null || sizes.length > 0,
    goTo,
    reveal,
    zoomBy: (direction: 1 | -1) => zoomTo(nextZoom(latest.current.scale, direction)),
    zoomTo,
    fit: (mode: FitMode) => {
      setPosition(positionAt());
      setZoom({ fit: mode, page });
    },
    rotate: () => {
      setPosition({ ...START, anchor: { ...START.anchor, page } });
      setRotation((old) => (old + 90) % 360);
    },
  };
  // Apart from the state, so that nobody takes the state for a ref.
  return [attach, state] as const;
}

export type DocumentView = ReturnType<typeof useDocumentView>[1];
