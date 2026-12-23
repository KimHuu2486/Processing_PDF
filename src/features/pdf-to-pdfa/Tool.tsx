import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { pdfToPdfaOperation, type PdfToPdfaMessages } from "./operation";
import tool from "./tool";

export default function PdfToPdfaTool() {
  const { t } = useI18n<PdfToPdfaMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={pdfToPdfaOperation}
      input="pdf"
      maxPages={30}
      output={{ suffix: "_pdfa", extension: ".pdf" }}
      submit={t("pdf-to-pdfa.submit")}
      done={t("pdf-to-pdfa.done")}
      limits={[t("pdf-to-pdfa.limit-password"), t("pdf-to-pdfa.limit-checked")]}
      remedy={{
        problem: "validation-failed",
        label: t("pdf-to-pdfa.pictures"),
        options: { asPictures: true },
      }}
    />
  );
}
