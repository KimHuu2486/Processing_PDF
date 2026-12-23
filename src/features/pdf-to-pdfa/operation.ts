import { messagesOf } from "../../platform/messages";
import { commonWarnings, flag, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type PdfToPdfaMessages = typeof vi;
const message = messagesOf<PdfToPdfaMessages>();

function describe(report: Report) {
  return {
    notes: [message("pdf-to-pdfa.standard", { standard: String(report.standard) })],
    warnings: [
      ...present([
        flag(report, "asPictures") && message("pdf-to-pdfa.as-pictures"),
        flag(report, "encryptionRemoved") && message("pdf-to-pdfa.unlocked"),
      ]),
      ...commonWarnings(report),
    ],
  };
}

export const pdfToPdfaOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/pdf",
  describe,
  explain: (problem) => (problem === "validation-failed" ? message("pdf-to-pdfa.failed") : undefined),
});
