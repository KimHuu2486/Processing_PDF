import { useMemo } from "react";

import { useI18n } from "../../platform/i18n";
import type { Size } from "../shared/editor/boxMath";
import { boundsOf, lineAt, type PageLine, quadOf } from "../shared/editor/pageLines";
import type { EditMessages } from "./operation";

export interface LinePickerProps {
  lines: readonly PageLine[];
  page: Size;
  onPick: (line: PageLine) => void;
}

/** How far from a line a press still means it, in points. Lines are too thin to hit with a finger. */
const REACH = 24;

/** The lines of text on a page, to choose one. */
export function LinePicker({ lines, page, onPick }: LinePickerProps) {
  const { t } = useI18n<EditMessages>();
  const boxes = useMemo(() => lines.map((line) => boundsOf(quadOf(line))), [lines]);
  return (
    <div
      role="group"
      aria-label={t("edit.replace-list")}
      className="absolute inset-0 cursor-pointer [--select:#1f5fbf]"
      onClick={(event) => {
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        const point = { x: ((event.clientX - left) / width) * page.width, y: ((event.clientY - top) / height) * page.height };
        const index = lineAt(lines, point, REACH);
        if (index !== null) onPick(lines[index]);
      }}
    >
      {lines.map((line, index) => (
        <button
          key={index}
          type="button"
          aria-label={t("edit.replace-line", { text: line.text })}
          // Presses go to the closest line, so that thin ones can be hit too.
          className="pointer-events-none absolute border border-dashed border-(--select) bg-(--select)/10 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--select)"
          style={{
            left: `${(boxes[index].x / page.width) * 100}%`,
            top: `${(boxes[index].y / page.height) * 100}%`,
            width: `${(boxes[index].width / page.width) * 100}%`,
            height: `${(boxes[index].height / page.height) * 100}%`,
          }}
          onClick={(event) => {
            event.stopPropagation();
            onPick(line);
          }}
        />
      ))}
    </div>
  );
}
