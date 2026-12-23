import { useI18n } from "../../platform/i18n";
import { PageRangeField } from "../../ui/primitives/PageRangeField";
import type { PageChoice } from "./usePageChoice";

export interface PageChoiceFieldProps {
  choice: PageChoice;
  pageCount: number;
  isDisabled?: boolean;
}

/** Which pages a tool works on, for its rarely used options. */
export function PageChoiceField({ choice, pageCount, isDisabled }: PageChoiceFieldProps) {
  const { t } = useI18n();
  return (
    <PageRangeField
      label={t("core.tool.pages-used")}
      value={choice.text}
      onChange={choice.onChange}
      pageCount={pageCount}
      emptyHelp={t("core.tool.pages-used-all")}
      isDisabled={isDisabled}
    />
  );
}
