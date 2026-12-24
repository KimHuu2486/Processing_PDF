import type { HTMLInputAutoCompleteAttribute, KeyboardEvent, ReactNode, Ref } from "react";
import {
  FieldError,
  Input,
  Label,
  Text,
  TextField as AriaTextField,
  type InputProps,
} from "react-aria-components";

import { cn } from "../../lib/cn";
import { errorStyles, helpStyles, inputStyles, labelStyles } from "./fieldStyles";

export interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
  /** Says what is wrong and how to fix it. Its presence marks the field invalid. */
  error?: string;
  /** Fixed text after the value, such as `.pdf`. */
  suffix?: string;
  type?: "text" | "password" | "email" | "url" | "date";
  inputMode?: InputProps["inputMode"];
  name?: string;
  placeholder?: string;
  autoComplete?: HTMLInputAutoCompleteAttribute;
  autoFocus?: boolean;
  isDisabled?: boolean;
  onBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: Ref<HTMLInputElement>;
  inputProps?: Pick<
    InputProps,
    "role" | "aria-valuenow" | "aria-valuemin" | "aria-valuemax" | "aria-valuetext" | "autoCapitalize" | "className" | "onFocus"
  >;
  /** Wraps the input, for controls that sit beside it. */
  frame?: (input: ReactNode) => ReactNode;
  className?: string;
}

export function TextField({
  label,
  help,
  error,
  suffix,
  placeholder,
  inputRef,
  inputProps,
  frame = (input) => input,
  onKeyDown,
  onBlur,
  autoComplete = "off",
  className,
  ...props
}: TextFieldProps) {
  const { className: inputClassName, ...restInput } = inputProps ?? {};
  const input = (
    <Input
      {...restInput}
      ref={inputRef}
      placeholder={placeholder}
      spellCheck={false}
      onKeyDown={onKeyDown}
      className={cn(inputStyles, inputClassName as string)}
    />
  );
  return (
    <AriaTextField
      {...props}
      autoComplete={autoComplete}
      onBlur={onBlur}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
      className={cn("grid min-w-0 content-start gap-1", className)}
    >
      <Label className={labelStyles}>{label}</Label>
      {frame(
        suffix ? (
          <span className="flex min-w-0 items-center gap-2">
            {input}
            <span className="shrink-0 text-text-2">{suffix}</span>
          </span>
        ) : (
          input
        ),
      )}
      {help && (
        <Text slot="description" className={helpStyles}>
          {help}
        </Text>
      )}
      <FieldError className={errorStyles}>{error}</FieldError>
    </AriaTextField>
  );
}
