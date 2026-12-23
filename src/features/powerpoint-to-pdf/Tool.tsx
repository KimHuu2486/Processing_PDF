import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { powerpointToPdfOperation, type PowerpointToPdfMessages } from "./operation";
import tool from "./tool";

export default function PowerpointToPdfTool() {
  const { t } = useI18n<PowerpointToPdfMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={powerpointToPdfOperation}
      input="pptx"
      maxPages={40}
      output={{ suffix: "", extension: ".pdf" }}
      submit={t("powerpoint-to-pdf.submit")}
      done={t("powerpoint-to-pdf.done")}
      limits={[t("powerpoint-to-pdf.limit-static"), t("powerpoint-to-pdf.limit-layout"), t("powerpoint-to-pdf.limit-macros")]}
    />
  );
}
