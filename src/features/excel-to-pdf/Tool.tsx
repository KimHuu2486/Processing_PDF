import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { excelToPdfOperation, type ExcelToPdfMessages } from "./operation";
import tool from "./tool";

export default function ExcelToPdfTool() {
  const { t } = useI18n<ExcelToPdfMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={excelToPdfOperation}
      input="xlsx"
      maxPages={100}
      output={{ suffix: "", extension: ".pdf" }}
      submit={t("excel-to-pdf.submit")}
      done={t("excel-to-pdf.done")}
      limits={[t("excel-to-pdf.limit-pages"), t("excel-to-pdf.limit-layout"), t("excel-to-pdf.limit-macros")]}
      option={{ name: "fitToWidth", label: t("excel-to-pdf.fit"), help: t("excel-to-pdf.fit-help") }}
    />
  );
}
