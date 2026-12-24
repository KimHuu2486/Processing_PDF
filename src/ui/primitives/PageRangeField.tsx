import type { ReactNode } from "react";

import { useStrings } from "../uiContext";
import { parsePageRange } from "./pageRange";
import { TextField } from "./TextField";

export interface PageRangeFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  pageCount: number;
  /** Shown while the field is empty instead of an error, for example "All pages". */
  emptyHelp?: string;
  autoFocus?: boolean;
  isDisabled?: boolean;
  onEnter?: () => void;
  /** Extra control below the field, such as a button that picks pages in a grid. */
  children?: ReactNode;
}

export function PageRangeField({
  value,
  pageCount,
  emptyHelp,
  onEnter,
  children,
  ...props
}: PageRangeFieldProps) {
  const strings = useStrings();
  const range = parsePageRange(value, pageCount);
  let help: string | undefined;
  let error: string | undefined;
  if (range.ok) help = strings.rangeCount(range.pages.length);
  else if (range.reason === "outside") error = strings.rangeOutside(range.page, pageCount);
  else if (range.reason === "syntax") error = strings.rangeSyntax;
  else help = emptyHelp ?? strings.rangeEmpty;

  return (
    <div className="grid gap-2">
      <TextField
        {...props}
        value={value}
        help={help}
        error={error}
        inputMode="text"
        onKeyDown={(event) => {
          if (event.key === "Enter") onEnter?.();
        }}
      />
      {children}
    </div>
  );
}
