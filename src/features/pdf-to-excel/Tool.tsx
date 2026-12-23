import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { pdfToExcelOperation, type PdfToExcelMessages } from "./operation";
import tool from "./tool";

export default function PdfToExcelTool() {
  const { t } = useI18n<PdfToExcelMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={pdfToExcelOperation}
      input="pdf"
      maxPages={50}
      output={{ suffix: "", extension: ".xlsx" }}
      submit={t("pdf-to-excel.submit")}
      done={t("pdf-to-excel.done")}
      limits={[t("pdf-to-excel.limit-lines"), t("pdf-to-excel.limit-numbers")]}
    />
  );
}
