import { useRef, type KeyboardEvent, type PointerEvent } from "react";

import { cn } from "../../lib/cn";
import type { CropMargins } from "../../pdf/types";
import { useI18n } from "../../platform/i18n";
import { moveFrame, resizeFrame, type Corner } from "./cropMath";
import type { CropMessages } from "./operation";

const CORNERS: readonly { corner: Corner; place: string }[] = [
  { corner: "north-west", place: "-top-5.5 -left-5.5 cursor-nwse-resize" },
  { corner: "north-east", place: "-top-5.5 -right-5.5 cursor-nesw-resize" },
  { corner: "south-west", place: "-bottom-5.5 -left-5.5 cursor-nesw-resize" },
  { corner: "south-east", place: "-right-5.5 -bottom-5.5 cursor-nwse-resize" },
];

const ARROWS: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export interface CropFrameProps {
  crop: CropMargins;
  /** Changes in a row with the same `group`, such as one drag, belong together. */
  onChange: (crop: CropMargins, group: string) => void;
  /** Smallest kept area, as fractions of the page. */
  minimum: { width: number; height: number };
  isDisabled?: boolean;
}

/** The kept area on top of a page. Fills its parent, which must have the size of the page. */
export function CropFrame({ crop, onChange, minimum, isDisabled = false }: CropFrameProps) {
  const { t } = useI18n<CropMessages>();
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; crop: CropMargins; corner: Corner | null; group: string } | null>(null);
  const isCropped = Object.values(crop).some((margin) => margin > 0);

  const apply = (from: CropMargins, corner: Corner | null, dx: number, dy: number, group: string) =>
    onChange(corner ? resizeFrame(from, corner, dx, dy, minimum) : moveFrame(from, dx, dy), group);

  const start = (event: PointerEvent, corner: Corner | null) => {
    event.stopPropagation();
    // A frame around the whole page cannot move, so a touch scrolls instead.
    if (isDisabled || event.button !== 0 || (!corner && !isCropped)) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    area.current?.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, crop, corner, group: `drag ${event.timeStamp}` };
  };

  const move = (event: PointerEvent) => {
    const active = drag.current;
    if (!active || !area.current) return;
    const { width, height } = area.current.getBoundingClientRect();
    apply(
      active.crop,
      active.corner,
      (event.clientX - active.x) / Math.max(width, 1),
      (event.clientY - active.y) / Math.max(height, 1),
      active.group,
    );
  };

  const stop = () => {
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent, corner: Corner | null) => {
    const arrow = ARROWS[event.key];
    if (!arrow || isDisabled) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? 0.05 : 0.01;
    apply(crop, corner, arrow[0] * step, arrow[1] * step, `keys ${corner}`);
  };

  const inset = (margins: CropMargins) => ({
    left: `${margins.left * 100}%`,
    top: `${margins.top * 100}%`,
    right: `${margins.right * 100}%`,
    bottom: `${margins.bottom * 100}%`,
  });

  return (
    <div
      ref={area}
      className="absolute inset-0"
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      {isCropped && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {/* The shadow covers everything outside the kept area. */}
          <div className="absolute shadow-[0_0_0_100vmax_rgb(0_0_0/0.5)]" style={inset(crop)} />
        </div>
      )}
      <div
        role="group"
        tabIndex={isDisabled ? -1 : 0}
        aria-disabled={isDisabled}
        aria-label={t("crop.frame")}
        onPointerDown={(event) => start(event, null)}
        onKeyDown={(event) => onKeyDown(event, null)}
        className={cn(
          "absolute border-2 border-select",
          isCropped && !isDisabled && "cursor-move touch-none",
        )}
        style={inset(crop)}
      >
        {CORNERS.map(({ corner, place }) => (
          <button
            key={corner}
            type="button"
            disabled={isDisabled}
            aria-label={t(`crop.corner.${corner}`)}
            onPointerDown={(event) => start(event, corner)}
            onKeyDown={(event) => onKeyDown(event, corner)}
            className={cn("absolute flex size-11 touch-none items-center justify-center rounded-full", place)}
          >
            <span className="size-3.5 rounded-full border-2 border-white bg-select shadow-overlay" />
          </button>
        ))}
      </div>
    </div>
  );
}
