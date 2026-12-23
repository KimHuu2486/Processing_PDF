import { useId } from "react";

import { labelStyles } from "./fieldStyles";

export interface ColorFieldProps {
  label: string;
  /** `#rrggbb` */
  value: string;
  onChange: (value: string) => void;
  isDisabled?: boolean;
}

/** The color picker of the system, which also works with touch and a keyboard. */
export function ColorField({ label, value, onChange, isDisabled }: ColorFieldProps) {
  const id = useId();
  return (
    <div className="grid min-w-0 content-start gap-1">
      <label htmlFor={id} className={labelStyles}>
        {label}
      </label>
      <span className="flex min-h-11 items-center gap-3 rounded-md border border-control bg-surface pr-3 pl-1.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus has-disabled:opacity-50">
        <input
          id={id}
          type="color"
          value={value}
          disabled={isDisabled}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-14 shrink-0 cursor-pointer appearance-none border-0 bg-transparent p-0 outline-none disabled:cursor-default [&::-moz-color-swatch]:h-7 [&::-moz-color-swatch]:rounded-sm [&::-moz-color-swatch]:border [&::-moz-color-swatch]:border-control [&::-webkit-color-swatch]:rounded-sm [&::-webkit-color-swatch]:border [&::-webkit-color-swatch]:border-control [&::-webkit-color-swatch-wrapper]:px-0 [&::-webkit-color-swatch-wrapper]:py-2"
        />
        <span aria-hidden className="text-text-2 uppercase tabular-nums">
          {value}
        </span>
      </span>
    </div>
  );
}
