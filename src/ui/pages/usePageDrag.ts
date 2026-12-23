import { useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const MOUSE_DISTANCE = 8;
const TOUCH_HOLD = 250;
const TOUCH_TOLERANCE = 8;
const EDGE = 48;
const EDGE_SPEED = 14;

export interface PageDrag {
  ids: readonly string[];
  x: number;
  y: number;
  /** False until the pointer moves, so a long press alone changes nothing. */
  hasMoved: boolean;
}

export interface PageDragOptions {
  isEnabled: boolean;
  scroller: () => HTMLElement | null;
  /** The pages that move when the drag starts on `id`. */
  idsFor: (id: string) => readonly string[];
  onDrop: (drag: PageDrag) => void;
}

interface Press {
  id: string;
  pointerId: number;
  isTouch: boolean;
  startX: number;
  startY: number;
}

/**
 * Pointer dragging for the page grid. A mouse drag starts after 8 px; a touch drag starts after
 * a 250 ms hold, and any earlier movement stays a scroll.
 */
export function usePageDrag({ isEnabled, scroller, idsFor, onDrop }: PageDragOptions) {
  const [press, setPress] = useState<Press | null>(null);
  const [drag, setDrag] = useState<PageDrag | null>(null);
  const latest = useRef<PageDrag | null>(null);
  const skipClick = useRef(false);

  const update = (next: PageDrag | null) => {
    latest.current = next;
    setDrag(next);
  };
  const stop = () => {
    if (latest.current) {
      skipClick.current = true;
      // The browser sends the click right after pointerup, if at all.
      setTimeout(() => (skipClick.current = false), 0);
    }
    setPress(null);
    update(null);
  };

  const onMove = useEffectEvent((event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    if (latest.current) {
      update({ ...latest.current, x: event.clientX, y: event.clientY, hasMoved: true });
      return;
    }
    const distance = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);
    if (press.isTouch) {
      if (distance > TOUCH_TOLERANCE) setPress(null);
    } else if (distance >= MOUSE_DISTANCE) {
      update({ ids: idsFor(press.id), x: event.clientX, y: event.clientY, hasMoved: true });
    }
  });
  const onUp = useEffectEvent((event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    const done = latest.current;
    stop();
    if (done?.hasMoved && event.type === "pointerup") onDrop(done);
  });
  const onHold = useEffectEvent(() => {
    if (press) update({ ids: idsFor(press.id), x: press.startX, y: press.startY, hasMoved: false });
  });
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || !latest.current) return;
    event.preventDefault();
    event.stopPropagation();
    stop();
  });

  useEffect(() => {
    if (!press) return;
    const move = (event: PointerEvent) => onMove(event);
    const up = (event: PointerEvent) => onUp(event);
    const key = (event: KeyboardEvent) => onKey(event);
    const contextMenu = (event: Event) => {
      if (press.isTouch) event.preventDefault();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key, true);
    window.addEventListener("contextmenu", contextMenu);
    const timer = press.isTouch ? setTimeout(() => onHold(), TOUCH_HOLD) : undefined;
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("contextmenu", contextMenu);
      clearTimeout(timer);
    };
  }, [press]);

  // Once a touch drag is active the page must not scroll. The listener cannot be passive, and
  // Safari only honours it when it exists before the touch starts.
  const getScroller = useEffectEvent(scroller);
  useEffect(() => {
    const element = isEnabled ? getScroller() : null;
    if (!element) return;
    const touchMove = (event: TouchEvent) => {
      if (latest.current && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchmove", touchMove, { passive: false });
    return () => element.removeEventListener("touchmove", touchMove);
  }, [isEnabled]);

  const isDragging = drag !== null;
  const scrollAtEdge = useEffectEvent(() => {
    const element = scroller();
    const rect = element?.getBoundingClientRect();
    if (!element || !rect || rect.height === 0 || !latest.current) return;
    const { y } = latest.current;
    const above = rect.top + EDGE - y;
    const below = y - (rect.bottom - EDGE);
    const push = above > 0 ? -above : below > 0 ? below : 0;
    if (push === 0) return;
    const before = element.scrollTop;
    element.scrollTop += Math.sign(push) * Math.min(1, Math.abs(push) / EDGE) * EDGE_SPEED;
    // Same pointer, new content below it: draw the drop position again.
    if (element.scrollTop !== before) update({ ...latest.current, hasMoved: true });
  });
  useEffect(() => {
    if (!isDragging) return;
    let frame = requestAnimationFrame(function tick() {
      scrollAtEdge();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [isDragging]);

  const onPointerDown = (event: ReactPointerEvent, id: string) => {
    skipClick.current = false;
    if (!isEnabled || event.button !== 0 || !event.isPrimary) return;
    setPress({
      id,
      pointerId: event.pointerId,
      isTouch: event.pointerType !== "mouse",
      startX: event.clientX,
      startY: event.clientY,
    });
  };

  /** True when the click only ends a drag. */
  const isDragClick = () => {
    const skip = skipClick.current;
    skipClick.current = false;
    return skip;
  };

  return { drag, onPointerDown, isDragClick };
}
