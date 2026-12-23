import { useI18n } from "../../platform/i18n";
import { PageRangeField } from "../../ui/primitives/PageRangeField";

export interface PagesFieldProps {
  value: string;
  onChange: (value: string) => void;
  pageCount: number;
  isDisabled?: boolean;
}

/** The pages that a tool changes. Empty means all. */
export function PagesField(props: PagesFieldProps) {
  const { t } = useI18n();
  return <PageRangeField {...props} label={t("core.tool.pages")} emptyHelp={t("core.tool.all-pages")} />;
}
