import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { wordToPdfOperation, type WordToPdfMessages } from "./operation";
import tool from "./tool";

export default function WordToPdfTool() {
  const { t } = useI18n<WordToPdfMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={wordToPdfOperation}
      input="docx"
      maxPages={100}
      output={{ suffix: "", extension: ".pdf" }}
      submit={t("word-to-pdf.submit")}
      done={t("word-to-pdf.done")}
      limits={[t("word-to-pdf.limit-layout"), t("word-to-pdf.limit-macros")]}
    />
  );
}
