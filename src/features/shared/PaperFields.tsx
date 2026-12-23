import { useI18n } from "../../platform/i18n";
import { NumberField } from "../../ui/primitives/NumberField";
import { Select } from "../../ui/primitives/Select";
import { describePaper, type Paper, PAPER_IDS } from "./paper";
import type { FieldChecks } from "./useFieldChecks";

/** In millimetres. Smaller or larger paper is not usable in common viewers. */
const MIN_SIDE = 10;
const MAX_SIDE = 5000;

export interface PaperFieldsProps {
  value: Paper;
  onChange: (paper: Paper) => void;
  checks: FieldChecks;
  isDisabled?: boolean;
}

/** A common paper size, or a size in millimetres. */
export function PaperFields({ value, onChange, checks, isDisabled }: PaperFieldsProps) {
  const { t, locale } = useI18n();
  const side = (name: "width" | "height") => (
    <NumberField
      label={t(`core.paper.${name}`)}
      value={value[name]}
      min={MIN_SIDE}
      max={MAX_SIDE}
      isDisabled={isDisabled}
      onChange={(length) => onChange({ ...value, [name]: length })}
      onTypedChange={checks.watch(`paper-${name}`)}
    />
  );
  return (
    <>
      <Select
        label={t("core.paper.label")}
        value={value.id}
        onChange={(id) => {
          checks.watch("paper-width")(0);
          checks.watch("paper-height")(0);
          onChange({ ...value, id });
        }}
        isDisabled={isDisabled}
        options={[
          ...PAPER_IDS.map((id) => ({ id, label: describePaper(id, locale) })),
          { id: "custom" as const, label: t("core.paper.custom") },
        ]}
      />
      {value.id === "custom" && (
        <div className="grid gap-4 md:grid-cols-2">
          {side("width")}
          {side("height")}
        </div>
      )}
    </>
  );
}
