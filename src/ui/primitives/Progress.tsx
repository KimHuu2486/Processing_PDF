import { Label, ProgressBar } from "react-aria-components";

import { formatPercent } from "../lib/format";
import { useStrings } from "../uiContext";

export interface ProgressProps {
  /** Names the step, for example "Đang gộp tệp 2 / 3". */
  label: string;
  /** 0 to 100 when it is real, otherwise null for a moving bar. */
  value: number | null;
}

export function Progress({ label, value }: ProgressProps) {
  const { locale } = useStrings();
  const percent = value === null ? undefined : formatPercent(value, locale);
  return (
    <ProgressBar
      value={value ?? undefined}
      isIndeterminate={value === null}
      valueLabel={percent}
      className="grid min-w-0 gap-2"
    >
      <span className="flex items-baseline justify-between gap-4">
        <Label className="min-w-0 text-base">{label}</Label>
        {percent && <span className="text-text-2 tabular-nums">{percent}</span>}
      </span>
      <span className="block h-1.5 overflow-hidden rounded-sm bg-control/30">
        {value === null ? (
          <span className="block h-full w-1/3 rounded-sm bg-text-2 motion-safe:animate-progress motion-reduce:w-full motion-reduce:opacity-50" />
        ) : (
          <span
            className="block h-full w-full origin-left rounded-sm bg-text-2 transition-transform duration-180 ease-ui"
            style={{ transform: `scaleX(${value / 100})` }}
          />
        )}
      </span>
    </ProgressBar>
  );
}
