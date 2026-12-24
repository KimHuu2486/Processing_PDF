import { useI18n } from "../../platform/i18n";
import { TextField } from "../../ui/primitives/TextField";
import type { OutputName } from "./useOutputName";

export function OutputNameField({ name, isDisabled }: { name: OutputName; isDisabled?: boolean }) {
  const { t } = useI18n();
  return (
    <TextField
      label={t("core.tool.output-name")}
      value={name.value}
      onChange={name.onChange}
      suffix={name.extension}
      isDisabled={isDisabled}
    />
  );
}
