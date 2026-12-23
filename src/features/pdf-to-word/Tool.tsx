import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { pdfToWordOperation, type PdfToWordMessages } from "./operation";
import tool from "./tool";

export default function PdfToWordTool() {
  const { t } = useI18n<PdfToWordMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={pdfToWordOperation}
      input="pdf"
      maxPages={30}
      output={{ suffix: "", extension: ".docx" }}
      submit={t("pdf-to-word.submit")}
      done={t("pdf-to-word.done")}
      limits={[t("pdf-to-word.limit-approximate"), t("pdf-to-word.limit-lost"), t("pdf-to-word.limit-scans")]}
    />
  );
}
