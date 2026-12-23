import { messagesOf } from "../../platform/messages";
import { list, pageList, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type PdfToHtmlMessages = typeof vi;
const message = messagesOf<PdfToHtmlMessages>();

function describe(report: Report) {
  const withoutText = list(report, "pagesWithoutText");
  return {
    warnings: present([
      withoutText.length > 0 && message("pdf-to-html.without-text", { pages: pageList(withoutText) }),
    ]),
  };
}

export const pdfToHtmlOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "text/html",
  describe,
});
