import { useI18n } from "../../platform/i18n";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { Select } from "../../ui/primitives/Select";
import { TextField } from "../../ui/primitives/TextField";
import { formatNumber, NUMBER_STYLES } from "./numberStyles";
import { POSITIONS, type PageNumbersMessages } from "./operation";
import type { Settings } from "./settings";

export interface NumberFieldsProps {
  settings: Settings;
  onChange: (next: Partial<Settings>) => void;
  isDisabled: boolean;
}

export function NumberFields({ settings, onChange, isDisabled }: NumberFieldsProps) {
  const { t } = useI18n<PageNumbersMessages>();
  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      <Select
        label={t("page-numbers.position")}
        value={settings.position}
        onChange={(position) => onChange({ position })}
        isDisabled={isDisabled}
        options={POSITIONS.map((id) => ({ id, label: t(`page-numbers.position.${id}`) }))}
      />
      <Select
        label={t("page-numbers.style")}
        value={settings.style}
        onChange={(style) => onChange({ style })}
        isDisabled={isDisabled}
        options={NUMBER_STYLES.map((id) => ({
          id,
          label: [1, 2, 3].map((number) => formatNumber(number, id)).join(", "),
        }))}
      />
    </div>
  );
}

export function MoreNumberFields({ settings, onChange, isDisabled }: NumberFieldsProps) {
  const { t } = useI18n<PageNumbersMessages>();
  return (
    <>
      <div className="grid gap-4 @lg:grid-cols-2">
        <TextField
          label={t("page-numbers.prefix")}
          value={settings.prefix}
          onChange={(prefix) => onChange({ prefix })}
          isDisabled={isDisabled}
        />
        <TextField
          label={t("page-numbers.suffix")}
          value={settings.suffix}
          onChange={(suffix) => onChange({ suffix })}
          isDisabled={isDisabled}
        />
      </div>
      <Checkbox
        label={t("page-numbers.with-total")}
        isSelected={settings.withTotal}
        onChange={(withTotal) => onChange({ withTotal })}
        isDisabled={isDisabled}
      />
    </>
  );
}
