import { Label, Text, TextArea as AriaTextArea, TextField } from "react-aria-components";

import { cn } from "../../lib/cn";
import { helpStyles, inputStyles, labelStyles } from "./fieldStyles";

export interface TextAreaProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
  rows?: number;
  autoFocus?: boolean;
  isDisabled?: boolean;
}

/** Text of several lines. It can be made taller by dragging its corner. */
export function TextArea({ label, help, rows = 8, ...props }: TextAreaProps) {
  return (
    <TextField {...props} className="grid min-w-0 content-start gap-1">
      <Label className={labelStyles}>{label}</Label>
      <AriaTextArea rows={rows} spellCheck={false} className={cn(inputStyles, "block resize-y py-2 leading-6")} />
      {help && (
        <Text slot="description" className={helpStyles}>
          {help}
        </Text>
      )}
    </TextField>
  );
}
