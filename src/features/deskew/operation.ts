import { messagesOf } from "../../platform/messages";
import { commonWarnings, list, pageList, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type DeskewMessages = typeof vi;
const message = messagesOf<DeskewMessages>();

function describe(report: Report) {
  const pages = list(report, "pages") as readonly { page: number; angle: number | null; changed: boolean }[];
  const turned = pages.filter(({ changed }) => changed).map(({ page }) => page);
  const unclear = pages.filter(({ angle }) => angle === null).map(({ page }) => page);
  return {
    title: turned.length > 0 ? message("deskew.done-count", { count: turned.length }) : message("deskew.unchanged"),
    notes: [
      turned.length > 0
        ? message("deskew.turned", { pages: pageList(turned) })
        : message("deskew.unchanged-file"),
    ],
    warnings: [
      ...present([unclear.length > 0 && message("deskew.unclear", { pages: pageList(unclear) })]),
      ...commonWarnings(report),
    ],
  };
}

export const deskewOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/pdf",
  describe,
});
