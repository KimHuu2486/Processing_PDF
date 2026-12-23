import { messagesOf } from "../../platform/messages";
import { count, officeWarnings, part, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type ExcelToPdfMessages = typeof vi;
const message = messagesOf<ExcelToPdfMessages>();

function describe(report: Report) {
  const removed = part(report, "removed");
  return {
    warnings: [
      ...present([
        count(removed, "externalReferences") > 0 &&
          message("excel-to-pdf.external", { count: count(removed, "externalReferences") }),
        count(removed, "formulas") > 0 && message("excel-to-pdf.formulas", { count: count(removed, "formulas") }),
      ]),
      ...officeWarnings(report),
    ],
  };
}

export const excelToPdfOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/pdf",
  describe,
  explain: (problem) => (problem === "type-mismatch" ? message("excel-to-pdf.mismatch") : undefined),
});
