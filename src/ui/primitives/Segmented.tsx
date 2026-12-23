import { useLayoutEffect, useRef, useState } from "react";
import { Label, Radio, RadioGroup } from "react-aria-components";

import { cn } from "../../lib/cn";
import { labelStyles } from "./fieldStyles";

export interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  /** Two to four short options. Use Select for more. */
  options: readonly { id: T; label: string }[];
  isDisabled?: boolean;
}

export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  isDisabled,
}: SegmentedProps<T>) {
  const ruler = useRef<HTMLDivElement>(null);
  const [isStacked, setStacked] = useState(false);
  const labels = options.map((option) => option.label).join("\n");

  useLayoutEffect(() => {
    const element = ruler.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const widest = Math.max(...[...element.children].map((child) => (child as HTMLElement).offsetWidth));
      setStacked(widest * element.children.length > element.offsetWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [labels]);

  return (
    <RadioGroup
      value={value}
      onChange={(next) => onChange(next as T)}
      isDisabled={isDisabled}
      orientation={isStacked ? "vertical" : "horizontal"}
      className="relative grid min-w-0 gap-1"
    >
      <Label className={labelStyles}>{label}</Label>
      {/* Measures the labels on one line, so the options stack before any label is cut. */}
      <div ref={ruler} aria-hidden className="invisible absolute inset-x-0 h-0 overflow-hidden">
        {options.map((option) => (
          <span key={option.id} className="absolute px-4 text-base whitespace-nowrap">
            {option.label}
          </span>
        ))}
      </div>
      <div className={cn("grid", !isStacked && "auto-cols-fr grid-flow-col")}>
        {options.map((option) => (
          <Radio
            key={option.id}
            value={option.id}
            className={cn(
              "relative flex min-h-11 cursor-pointer items-center border border-control bg-surface px-3 text-base text-text transition-colors duration-120 ease-ui hover:bg-sunken",
              "data-selected:z-1 data-selected:border-select data-selected:bg-select-subtle data-selected:inset-ring data-selected:inset-ring-select",
              "data-focus-visible:z-2 data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-focus data-disabled:opacity-50",
              isStacked
                ? "-mt-px first:mt-0 first:rounded-t-md last:rounded-b-md"
                : "-ml-px justify-center text-center first:ml-0 first:rounded-l-md last:rounded-r-md",
            )}
          >
            {option.label}
          </Radio>
        ))}
      </div>
    </RadioGroup>
  );
}
