import { Check, ChevronDown } from "lucide-react";
import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Text,
} from "react-aria-components";

import { cn } from "../../lib/cn";
import { useStrings } from "../uiContext";
import { helpStyles, inputStyles, labelStyles } from "./fieldStyles";
import { Icon } from "./Icon";
import { itemStyles, popoverStyles } from "./overlayStyles";

export interface SelectProps<T extends string> {
  label: string;
  value: T | null;
  onChange: (value: T) => void;
  options: readonly { id: T; label: string }[];
  help?: string;
  isDisabled?: boolean;
}

export function Select<T extends string>({
  label,
  value,
  onChange,
  options,
  help,
  isDisabled,
}: SelectProps<T>) {
  const strings = useStrings();
  return (
    <AriaSelect
      value={value}
      onChange={(next) => next !== null && onChange(next as T)}
      placeholder={strings.selectPlaceholder}
      isDisabled={isDisabled}
      className="grid min-w-0 content-start gap-1"
    >
      <Label className={labelStyles}>{label}</Label>
      <Button className={cn(inputStyles, "flex cursor-pointer items-center gap-2 text-left hover:bg-sunken")}>
        <SelectValue className="min-w-0 flex-1 truncate" />
        <Icon icon={ChevronDown} />
      </Button>
      {help && (
        <Text slot="description" className={helpStyles}>
          {help}
        </Text>
      )}
      {/* Not a sheet: the library reads the options from the popover while it is closed. */}
      <Popover offset={4} containerPadding={8} className={cn(popoverStyles, "min-w-(--trigger-width)")}>
        <ListBox items={options.map((option) => ({ ...option }))} className="outline-none">
          {(option) => (
            <ListBoxItem id={option.id} textValue={option.label} className={itemStyles}>
              {({ isSelected }) => (
                <>
                  <span className="min-w-0 flex-1">{option.label}</span>
                  {isSelected && <Icon icon={Check} className="text-select" />}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
