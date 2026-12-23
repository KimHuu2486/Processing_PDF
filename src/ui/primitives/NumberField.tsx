import { Minus, Plus } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { Button, Group } from "react-aria-components";

import { parseDecimal } from "../lib/format";
import { useStrings } from "../uiContext";
import { Icon } from "./Icon";
import { TextField } from "./TextField";

export interface NumberFieldProps {
  /** Include the unit, for example "Lề (mm)". */
  label: string;
  value: number;
  /** Called only with numbers inside the limits. */
  onChange: (value: number) => void;
  /** Follows the typed text: null while it is not an accepted number. */
  onTypedChange?: (value: number | null) => void;
  /** Runs on Enter when the typed number is accepted. */
  onEnter?: (value: number) => void;
  min?: number;
  max?: number;
  help?: string;
  /** Whole numbers get the plain digit keypad. */
  allowDecimals?: boolean;
  autoFocus?: boolean;
  isDisabled?: boolean;
}

const stepButton =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-control bg-surface transition-colors duration-120 ease-ui hover:bg-sunken disabled:cursor-default disabled:opacity-40";

export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  allowDecimals = true,
  onTypedChange,
  onEnter,
  ...props
}: NumberFieldProps) {
  const strings = useStrings();
  // The typed text is kept only while it differs from the accepted value.
  const [draft, setDraft] = useState<string | null>(null);
  const [showProblem, setShowProblem] = useState(false);

  const format = (number: number) =>
    new Intl.NumberFormat(strings.locale, { maximumFractionDigits: 2, useGrouping: false }).format(
      number,
    );
  const read = (text: string) => {
    const number = parseDecimal(text);
    return number !== null && (allowDecimals || Number.isInteger(number)) ? number : null;
  };
  const isInside = (number: number | null): number is number =>
    number !== null && number >= min && number <= max;

  const typed = draft === null ? value : read(draft);
  const error =
    !showProblem || isInside(typed)
      ? undefined
      : typed === null || max === Number.MAX_SAFE_INTEGER
        ? strings.numberInvalid
        : strings.numberRange(format(min), format(max));

  const type = (text: string) => {
    setDraft(text);
    setShowProblem(false);
    const number = read(text);
    onTypedChange?.(isInside(number) ? number : null);
    if (isInside(number) && number !== value) onChange(number);
  };

  const step = (amount: number) => {
    const next = Math.min(max, Math.max(min, Math.round((value + amount) * 100) / 100));
    setDraft(null);
    setShowProblem(false);
    onTypedChange?.(next);
    if (next !== value) onChange(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && onEnter) {
      event.preventDefault();
      if (isInside(typed)) onEnter(typed);
      else setShowProblem(true);
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step((event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 10 : 1));
  };

  return (
    <TextField
      {...props}
      label={label}
      value={draft ?? format(value)}
      onChange={type}
      onBlur={() => {
        if (isInside(typed)) setDraft(null);
        else setShowProblem(true);
      }}
      onKeyDown={onKeyDown}
      error={error}
      inputMode={allowDecimals ? "decimal" : "numeric"}
      inputProps={{
        role: "spinbutton",
        "aria-valuenow": value,
        "aria-valuemin": min,
        "aria-valuemax": max === Number.MAX_SAFE_INTEGER ? undefined : max,
        className: "text-center",
        onFocus: (event) => event.currentTarget.select(),
      }}
      frame={(input) => (
        <Group className="flex items-center gap-2" aria-label={label}>
          <Button
            aria-label={strings.decrease(label)}
            isDisabled={props.isDisabled || value <= min}
            onPress={() => step(-1)}
            excludeFromTabOrder
            className={stepButton}
          >
            <Icon icon={Minus} />
          </Button>
          {input}
          <Button
            aria-label={strings.increase(label)}
            isDisabled={props.isDisabled || value >= max}
            onPress={() => step(1)}
            excludeFromTabOrder
            className={stepButton}
          >
            <Icon icon={Plus} />
          </Button>
        </Group>
      )}
    />
  );
}
