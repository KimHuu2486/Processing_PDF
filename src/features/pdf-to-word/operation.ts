import { messagesOf } from "../../platform/messages";
import { count, list, pageList, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type PdfToWordMessages = typeof vi;
const message = messagesOf<PdfToWordMessages>();

function describe(report: Report) {
  const withoutText = list(report, "pagesWithoutText");
  const unreadable = count(report, "unreadableCharacters");
  return {
    warnings: present([
      withoutText.length > 0 && message("pdf-to-word.without-text", { pages: pageList(withoutText) }),
      unreadable > 0 && message("pdf-to-word.unreadable", { count: unreadable }),
    ]),
  };
}

export const pdfToWordOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  describe,
});
