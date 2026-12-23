import { useEffect, useRef, type PointerEvent } from "react";

import { useI18n } from "../../platform/i18n";
import type { Point } from "../shared/editor/boxMath";
import { INK_COLORS, type InkColor, strokePath } from "./ink";
import type { SignMessages } from "./operation";

export type Stroke = readonly Point[];

export interface DrawingPadProps {
  strokes: readonly Stroke[];
  color: InkColor;
  onChange: (strokes: readonly Stroke[]) => void;
}

/** White in every theme, like the page that the ink goes on. */
export function DrawingPad({ strokes, color, onChange }: DrawingPadProps) {
  const { t } = useI18n<SignMessages>();
  const pointer = useRef<number | null>(null);
  // Several moves can arrive before React renders again.
  const latest = useRef(strokes);
  useEffect(() => {
    latest.current = strokes;
  }, [strokes]);

  const update = (next: readonly Stroke[]) => {
    latest.current = next;
    onChange(next);
  };
  const pointsOf = (event: PointerEvent<HTMLElement>): Point[] => {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const fine = event.nativeEvent.getCoalescedEvents?.() ?? [];
    return (fine.length > 0 ? fine : [event]).map(({ clientX, clientY }) => ({ x: clientX - left, y: clientY - top }));
  };
  const end = (event: PointerEvent) => {
    if (event.pointerId === pointer.current) pointer.current = null;
  };

  return (
    <div
      role="img"
      aria-label={t("sign.dialog.pad")}
      className="relative h-48 w-full cursor-crosshair touch-none overflow-hidden rounded-md border border-control bg-white select-none"
      onPointerDown={(event) => {
        if (event.button !== 0 || pointer.current !== null) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        pointer.current = event.pointerId;
        update([...latest.current, pointsOf(event).slice(-1)]);
      }}
      onPointerMove={(event) => {
        if (event.pointerId !== pointer.current) return;
        const current = latest.current;
        update([...current.slice(0, -1), [...current[current.length - 1], ...pointsOf(event)]]);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span aria-hidden className="absolute inset-x-6 bottom-12 border-b border-neutral-400" />
      <svg aria-hidden className="absolute inset-0 size-full" fill="none" stroke={INK_COLORS[color]} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        {strokes.map((stroke, index) => (
          <path key={index} d={strokePath(stroke)} />
        ))}
      </svg>
    </div>
  );
}
