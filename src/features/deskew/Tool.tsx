import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { deskewOperation, type DeskewMessages } from "./operation";
import tool from "./tool";

export default function DeskewTool() {
  const { t } = useI18n<DeskewMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={deskewOperation}
      input="pdf"
      maxPages={30}
      output={{ suffix: "_straight", extension: ".pdf" }}
      submit={t("deskew.submit")}
      done={t("deskew.done")}
      limits={[t("deskew.limit-range"), t("deskew.limit-corners")]}
    />
  );
}
