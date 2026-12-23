import { ChevronLeft, ChevronRight } from "lucide-react";

import type { FieldValue } from "../../pdf/formFields";
import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { Select } from "../../ui/primitives/Select";
import { TextArea } from "../../ui/primitives/TextArea";
import { TextField } from "../../ui/primitives/TextField";
import type { FillFormMessages, ReportedField } from "./operation";
import { limitText } from "./values";

export interface FieldControlProps {
  field: ReportedField;
  value: FieldValue;
  onChange: (value: FieldValue) => void;
  /** Missing at the ends of the form. */
  onPrevious?: () => void;
  onNext?: () => void;
}

const NONE = "none";

/** One field at a size for fingers, with the way to its neighbours. */
export function FieldControl({ field, value, onChange, onPrevious, onNext }: FieldControlProps) {
  const { t } = useI18n<FillFormMessages>();
  const { kind, options, maxLength } = field;
  // Values can be any text, so the choices go by their number.
  const choice = (
    <Select
      label={t("fill-form.choose")}
      value={String(options.findIndex((option) => option.value === (Array.isArray(value) ? value[0] : value))).replace("-1", NONE)}
      onChange={(id) => {
        const chosen = id === NONE ? null : options[Number(id)].value;
        onChange(kind === "list" ? (chosen === null ? [] : [chosen]) : kind === "dropdown" ? (chosen ?? "") : chosen);
      }}
      options={[{ id: NONE, label: t("fill-form.none") }, ...options.map(({ label }, index) => ({ id: String(index), label }))]}
    />
  );
  const text = {
    value: typeof value === "string" ? value : "",
    onChange: (next: string) => onChange(limitText(next, maxLength)),
    help: maxLength ? t("fill-form.limit", { max: maxLength }) : undefined,
  };
  return (
    <>
      {kind === "text" &&
        (field.isMultiline ? (
          <TextArea {...text} label={t("fill-form.content")} rows={3} autoFocus />
        ) : (
          <TextField
            {...text}
            label={t("fill-form.content")}
            autoFocus
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) onNext?.();
            }}
          />
        ))}
      {kind === "checkbox" && options.length === 0 && (
        <Checkbox label={t("fill-form.yes")} isSelected={value === true} onChange={onChange} />
      )}
      {options.length > 0 && !field.allowsSeveral && choice}
      {field.allowsOther && <TextField {...text} label={t("fill-form.other")} />}
      {field.allowsSeveral && (
        <div>
          {options.map((option) => {
            const chosen = Array.isArray(value) ? (value as readonly string[]) : [];
            return (
              <Checkbox
                key={option.value}
                label={option.label}
                isSelected={chosen.includes(option.value)}
                onChange={(isSelected) =>
                  onChange(options.map((item) => item.value).filter((item) => (item === option.value ? isSelected : chosen.includes(item))))
                }
              />
            );
          })}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button icon={ChevronLeft} isDisabled={!onPrevious} onPress={onPrevious}>
          {t("fill-form.previous")}
        </Button>
        <Button icon={ChevronRight} isDisabled={!onNext} onPress={onNext}>
          {t("fill-form.next")}
        </Button>
      </div>
    </>
  );
}
