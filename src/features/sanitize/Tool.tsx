import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { sanitizeOperation, type SanitizeMessages } from "./operation";
import tool from "./tool";

export default function SanitizeTool() {
  const { t } = useI18n<SanitizeMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={sanitizeOperation}
      input="pdf"
      maxPages={100}
      output={{ suffix: "_clean", extension: ".pdf" }}
      submit={t("sanitize.submit")}
      done={t("sanitize.done")}
      limits={[t("sanitize.limit-removes"), t("sanitize.limit-keeps"), t("sanitize.limit-not-redaction")]}
      option={{ name: "removeLinks", label: t("sanitize.links"), help: t("sanitize.links-help") }}
    />
  );
}
