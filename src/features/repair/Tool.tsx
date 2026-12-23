import { useI18n } from "../../platform/i18n";
import { ServerTool } from "../shared/ServerTool";
import { repairOperation, type RepairMessages } from "./operation";
import tool from "./tool";

export default function RepairTool() {
  const { t } = useI18n<RepairMessages>();
  return (
    <ServerTool
      tool={tool}
      operation={repairOperation}
      input="damaged-pdf"
      maxPages={100}
      output={{ suffix: "_repaired", extension: ".pdf" }}
      submit={t("repair.submit")}
      done={t("repair.done")}
      limits={[t("repair.limit-partial"), t("repair.limit-undetected")]}
    />
  );
}
