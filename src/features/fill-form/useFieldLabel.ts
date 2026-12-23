import { useI18n } from "../../platform/i18n";
import type { FillFormMessages } from "./operation";
import type { Spot } from "./values";

/** What the form calls a field, and which choice a box stands for. */
export function useFieldLabel() {
  const { t } = useI18n<FillFormMessages>();
  return ({ field, place }: Pick<Spot, "field" | "place">) => {
    const own = field.label ?? field.name;
    const name = field.isRequired ? t("fill-form.field", { name: own }) : own;
    if (place.option === undefined) return name;
    const option = field.options.find(({ value }) => value === place.option)?.label ?? place.option;
    return t("fill-form.option", { name, option });
  };
}
