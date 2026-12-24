import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { cn } from "../../../lib/cn";
import { useI18n } from "../../../platform/i18n";
import { boxAround, clamp, moveBox, resizeBox, type Box, type Corner, type Point, type Size } from "./boxMath";
import type { EditorObject } from "./useEditorObjects";

export interface PageObjectsProps<T extends EditorObject> {
  /** Size of the page in points. The parent must have the same proportions. */
  page: Size;
  /** The objects on this page. */
  objects: readonly T[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** `group` is the same for all steps of one drag or a row of key presses. */
  onChange: (id: string, box: Box, group: string) => void;
  onRemove: (id: string) => void;
  label: (object: T) => string;
  /** What an object looks like. It fills its box. */
  children?: (object: T) => ReactNode;
  /** Look of an object that is not selected. */
  className?: string;
  /** Shortest side, in points. */
  minimum?: number | ((object: T) => number);
  keepsAspect?: (object: T) => boolean;
  /** Given while a drawing tool is active: a drag on the page makes a new box. */
  onDraw?: (box: Box) => void;
  /**
   * Given while a pen or a text marker is active: the way of the pointer counts, not a box. It
   * goes across objects, and two fingers still zoom.
   */
  trace?: {
    readonly preview: (points: readonly Point[]) => ReactNode;
    readonly onEnd: (points: readonly Point[]) => void;
  };
  /** Given while a drawing tool is active: a press without a drag. Otherwise it ends the selection. */
  onPress?: (point: Point) => void;
  /** What the user can do with an object besides selecting and removing it. */
  mobility?: (object: T) => "free" | "fixed-size" | "fixed";
  isDisabled?: boolean;
}

/** Shorter movements, in pixels, count as a press. */
const JITTER = 3;

const ARROWS: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

// Handles look 12 px and respond at 44. On small objects they lie mostly outside,
// which leaves the middle free for moving.
const NEAR = "calc(min(22px, 25%) - 44px)";
const CORNERS: readonly { corner: Corner; cursor: string; place: object; dotPlace: object }[] = [
  { corner: "north-west", cursor: "cursor-nwse-resize", place: { left: NEAR, top: NEAR }, dotPlace: { left: 0, top: 0 } },
  { corner: "north-east", cursor: "cursor-nesw-resize", place: { right: NEAR, top: NEAR }, dotPlace: { left: "100%", top: 0 } },
  { corner: "south-west", cursor: "cursor-nesw-resize", place: { left: NEAR, bottom: NEAR }, dotPlace: { left: 0, top: "100%" } },
  { corner: "south-east", cursor: "cursor-nwse-resize", place: { right: NEAR, bottom: NEAR }, dotPlace: { left: "100%", top: "100%" } },
];

interface Gesture {
  readonly from: Point;
  readonly group: string;
  /** The object that moves or changes its size. Without one a new box is drawn. */
  readonly target?: { id: string; box: Box; corner: Corner | null; keepsAspect: boolean; minimum: number; isFixed: boolean };
  hasMoved: boolean;
  /** The way of the pointer in page units, for `trace`. */
  readonly points: Point[];
}

/** The objects on a page, on top of its picture: selection, moving, resizing and drawing. */
export function PageObjects<T extends EditorObject>({
  page,
  objects,
  selectedId,
  onSelect,
  onChange,
  onRemove,
  label,
  children,
  className,
  minimum = 6,
  keepsAspect = () => false,
  onDraw,
  trace,
  onPress,
  mobility = () => "free",
  isDisabled = false,
}: PageObjectsProps<T>) {
  const { t } = useI18n();
  const helpId = useId();
  const layer = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  /** The browser sends a click after a drag, which must not end the selection. */
  const ignoresClick = useRef(false);
  const gestureCount = useRef(0);
  const [draft, setDraft] = useState<Box | null>(null);
  const selected = objects.find(({ id }) => id === selectedId);
  const [way, setWay] = useState<readonly Point[] | null>(null);
  const isTracing = trace !== undefined && !isDisabled;
  const canDraw = isTracing || ((onDraw !== undefined || onPress !== undefined) && !isDisabled);
  const minimumOf = (object: T) => (typeof minimum === "function" ? minimum(object) : minimum);

  // A new object takes the focus, so that the keyboard goes on from there.
  const lastSelected = useRef(selectedId);
  useEffect(() => {
    if (lastSelected.current === selectedId) return;
    lastSelected.current = selectedId;
    const element = [...(layer.current?.children ?? [])].find(
      (child) => child instanceof HTMLElement && child.dataset.object === selectedId,
    ) as HTMLElement | undefined;
    if (element && element !== document.activeElement) element.focus();
  }, [selectedId]);

  const toPage = ({ clientX, clientY }: { clientX: number; clientY: number }): Point => {
    const { left, top, width, height } = layer.current!.getBoundingClientRect();
    return {
      x: ((clientX - left) / Math.max(1, width)) * page.width,
      y: ((clientY - top) / Math.max(1, height)) * page.height,
    };
  };

  const onPage = ({ x, y }: Point): Point => ({ x: clamp(x, 0, page.width), y: clamp(y, 0, page.height) });

  const begin = (event: PointerEvent<HTMLElement>, target?: Gesture["target"]) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    gestureCount.current += 1;
    ignoresClick.current = false;
    gesture.current = {
      from: { x: event.clientX, y: event.clientY },
      group: `drag-${target?.id ?? "new"}-${gestureCount.current}`,
      target,
      hasMoved: false,
      points: [toPage(event)],
    };
  };

  const rulesOf = (object: T) => ({
    keepsAspect: keepsAspect(object), minimum: minimumOf(object), isFixed: mobility(object) === "fixed",
  });

  const pressObject = (event: PointerEvent<HTMLElement>, object: T) => {
    event.stopPropagation();
    ignoresClick.current = false;
    if (isDisabled || event.button !== 0) return;
    // A finger scrolls over an object until a tap has selected it.
    if (event.pointerType === "touch" && object.id !== selectedId && !canDraw) return;
    event.currentTarget.focus({ preventScroll: true });
    onSelect(object.id);
    begin(event, { id: object.id, box: object.box, corner: null, ...rulesOf(object) });
  };

  const move = (event: PointerEvent) => {
    const active = gesture.current;
    if (!active) return;
    const { from, target, group } = active;
    if (!active.hasMoved && Math.hypot(event.clientX - from.x, event.clientY - from.y) < JITTER) return;
    active.hasMoved = true;
    const start = toPage({ clientX: from.x, clientY: from.y });
    const now = toPage(event);
    if (!target) {
      if (isTracing) {
        // Browsers join quick movements into one event.
        const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
        active.points.push(...(events.length > 0 ? events : [event]).map(toPage).map(onPage));
        setWay([...active.points]);
      } else if (onDraw) setDraft(boxAround(start, now, page));
      return;
    }
    if (target.isFixed) return;
    const [dx, dy] = [now.x - start.x, now.y - start.y];
    const box = target.corner
      ? resizeBox(target.box, target.corner, dx, dy, page, target)
      : moveBox(target.box, dx, dy, page);
    onChange(target.id, box, group);
  };

  const finish = (event: PointerEvent, isCancelled = false) => {
    const active = gesture.current;
    gesture.current = null;
    setDraft(null);
    setWay(null);
    if (!active) return;
    ignoresClick.current = true;
    if (active.target || isCancelled) return;
    if (!active.hasMoved) return onPress && !isDisabled ? onPress(active.points[0]) : onSelect(null);
    if (isTracing) return trace.onEnd(active.points);
    const box = boxAround(toPage({ clientX: active.from.x, clientY: active.from.y }), toPage(event), page);
    const shortest = typeof minimum === "function" ? 6 : minimum;
    if (box.width >= shortest && box.height >= shortest) onDraw?.(box);
  };

  const onKeyDown = (event: KeyboardEvent, object: T) => {
    const arrow = ARROWS[event.key];
    if (event.key === "Escape") onSelect(null);
    else if (isDisabled) return;
    else if (event.key === "Delete" || event.key === "Backspace") {
      onRemove(object.id);
      layer.current?.closest<HTMLElement>("[role=region]")?.focus({ preventScroll: true });
    } else if (event.key === "Enter" || event.key === " ") onSelect(object.id);
    else if (arrow) {
      const freedom = mobility(object);
      if (freedom === "fixed" || (freedom === "fixed-size" && event.altKey)) return event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      const [dx, dy] = [arrow[0] * step, arrow[1] * step];
      const box = event.altKey
        ? resizeBox(object.box, "south-east", dx, dy, page, rulesOf(object))
        : moveBox(object.box, dx, dy, page);
      onChange(object.id, box, `keys-${object.id}`);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const place = ({ x, y, width, height }: Box) => ({
    left: `${(x / page.width) * 100}%`,
    top: `${(y / page.height) * 100}%`,
    width: `${(width / page.width) * 100}%`,
    height: `${(height / page.height) * 100}%`,
  });

  return (
    <div
      ref={layer}
      data-page-objects
      // Pages are white in every theme, so the selection keeps its dark colour.
      className={cn("@container absolute inset-0 [--select:#1f5fbf]", canDraw && "cursor-crosshair", canDraw && (isTracing ? "touch-pinch-zoom" : "touch-none"))}
      onPointerDown={(event) => {
        if (canDraw && event.button === 0) begin(event);
      }}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={(event) => finish(event, true)}
      onClick={(event) => {
        if (event.target === layer.current && !canDraw && !ignoresClick.current) onSelect(null);
        ignoresClick.current = false;
      }}
    >
      <p id={helpId} hidden>
        {t("core.editor.help")}
      </p>
      {objects.map((object) => (
        <div
          key={object.id}
          data-object={object.id}
          role="button"
          tabIndex={isDisabled ? -1 : 0}
          aria-label={label(object)}
          aria-pressed={object.id === selectedId}
          aria-disabled={isDisabled}
          aria-describedby={helpId}
          onFocus={() => {
            if (!isDisabled && object.id !== selectedId) onSelect(object.id);
          }}
          onPointerDown={(event) => pressObject(event, object)}
          onClick={(event) => {
            event.stopPropagation();
            if (!isDisabled && !ignoresClick.current) event.currentTarget.focus({ preventScroll: true });
          }}
          onKeyDown={(event) => onKeyDown(event, object)}
          className={cn(
            "absolute select-none",
            className,
            !isDisabled && (mobility(object) === "fixed" ? "cursor-pointer" : "cursor-move"),
            isTracing && "pointer-events-none",
            object.id === selectedId && "touch-none outline-2 outline-select",
          )}
          style={place(object.box)}
        >
          {children?.(object)}
        </div>
      ))}
      {selected && !isDisabled && !isTracing && mobility(selected) === "free" && (
        <div aria-hidden="true" className="pointer-events-none absolute" style={place(selected.box)}>
          {CORNERS.map(({ corner, cursor, place: near, dotPlace }) => (
            <div key={corner}>
              <div
                data-corner={corner}
                className={cn("pointer-events-auto absolute size-11 touch-none", cursor)}
                style={near}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  if (event.button !== 0) return;
                  begin(event, { id: selected.id, box: selected.box, corner, ...rulesOf(selected) });
                }}
                onClick={(event) => event.stopPropagation()}
              />
              <span
                className="absolute size-3 -translate-1/2 rounded-full border-2 border-white bg-select shadow-overlay"
                style={dotPlace}
              />
            </div>
          ))}
        </div>
      )}
      {way && trace?.preview(way)}
      {draft && <div className="pointer-events-none absolute border-2 border-select bg-select/10" style={place(draft)} />}
    </div>
  );
}
