import { Check } from "lucide-react";
import { useId } from "react";
import { Checkbox as AriaCheckbox, Switch as AriaSwitch } from "react-aria-components";

import { cn } from "../../lib/cn";
import { helpStyles } from "./fieldStyles";

export interface ToggleProps {
  label: string;
  help?: string;
  isSelected: boolean;
  onChange: (isSelected: boolean) => void;
  isDisabled?: boolean;
}

const row =
  "group flex min-h-11 cursor-pointer items-center gap-3 rounded-md py-2 text-base text-text data-disabled:cursor-default data-disabled:opacity-50";
const focusRing =
  "group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus";

export function Checkbox({ label, help, ...props }: ToggleProps) {
  const helpId = useId();
  return (
    <div>
      <AriaCheckbox {...props} aria-describedby={help ? helpId : undefined} className={row}>
        <span
          className={cn(
            "flex size-5 shrink-0 items-center justify-center rounded-sm border border-control bg-surface text-transparent transition-colors duration-120 ease-ui",
            "group-data-selected:border-select group-data-selected:bg-select group-data-selected:text-on-select",
            focusRing,
          )}
        >
          <Check aria-hidden size={16} strokeWidth={2.5} />
        </span>
        <span className="min-w-0 wrap-anywhere">{label}</span>
      </AriaCheckbox>
      {help && (
        <p id={helpId} className={cn(helpStyles, "-mt-1 pl-8")}>
          {help}
        </p>
      )}
    </div>
  );
}

export function Switch({ label, help, ...props }: ToggleProps) {
  const helpId = useId();
  return (
    <div>
      <AriaSwitch
        {...props}
        aria-describedby={help ? helpId : undefined}
        className={cn(row, "justify-between")}
      >
        <span className="min-w-0">{label}</span>
        <span
          className={cn(
            "flex h-6 w-11 shrink-0 items-center rounded-lg border border-control bg-surface px-[3px] transition-colors duration-120 ease-ui group-data-selected:border-select group-data-selected:bg-select",
            focusRing,
          )}
        >
          <span className="size-4 rounded-md bg-control transition-transform duration-120 ease-ui group-data-selected:translate-x-5 group-data-selected:bg-on-select" />
        </span>
      </AriaSwitch>
      {help && (
        <p id={helpId} className={cn(helpStyles, "-mt-1 pr-14")}>
          {help}
        </p>
      )}
    </div>
  );
}
