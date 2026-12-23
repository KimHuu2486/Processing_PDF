import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { pdfToHtmlOperation, type PdfToHtmlMessages } from "./operation";
import tool from "./tool";

export default function PdfToHtmlTool() {
  const { t } = useI18n<PdfToHtmlMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={pdfToHtmlOperation}
      input="pdf"
      maxPages={50}
      output={{ suffix: "", extension: ".html" }}
      submit={t("pdf-to-html.submit")}
      done={t("pdf-to-html.done")}
      limits={[t("pdf-to-html.limit-lost"), t("pdf-to-html.limit-fixed")]}
    />
  );
}
