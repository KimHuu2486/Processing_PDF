import { coreMessage, messagesOf } from "../../platform/messages";
import { commonWarnings, count, flag, list, pageList, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type RepairMessages = typeof vi;
const message = messagesOf<RepairMessages>();

function describe(report: Report) {
  const emptyPages = list(report, "emptyPages");
  const damagedPages = list(report, "damagedPages");
  const damagedStreams = count(report, "damagedStreams");
  const hasDamage = flag(report, "damageFound");
  return {
    title: hasDamage ? undefined : message("repair.no-damage"),
    notes: present([flag(report, "encrypted") && coreMessage("core.server.keeps-password")]),
    warnings: [
      ...present([
        count(report, "lostPages") > 0 && message("repair.lost-pages", { count: count(report, "lostPages") }),
        hasDamage && emptyPages.length > 0 && message("repair.empty-pages", { pages: pageList(emptyPages) }),
        damagedPages.length > 0 && message("repair.damaged-pages", { pages: pageList(damagedPages) }),
        damagedStreams > damagedPages.length && message("repair.damaged-parts", { count: damagedStreams }),
        flag(report, "pageTreeRebuilt") && message("repair.order-rebuilt"),
      ]),
      ...commonWarnings(report),
    ],
  };
}

export const repairOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/pdf",
  describe,
});
