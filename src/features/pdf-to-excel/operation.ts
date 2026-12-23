import { messagesOf } from "../../platform/messages";
import { count, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type PdfToExcelMessages = typeof vi;
const message = messagesOf<PdfToExcelMessages>();

function describe(report: Report) {
  return { title: message("pdf-to-excel.done-count", { count: count(report, "tables") }) };
}

export const pdfToExcelOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  describe,
});
