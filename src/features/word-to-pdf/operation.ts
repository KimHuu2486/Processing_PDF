import { messagesOf } from "../../platform/messages";
import { count, officeWarnings, part, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type WordToPdfMessages = typeof vi;
const message = messagesOf<WordToPdfMessages>();

function describe(report: Report) {
  const removed = part(report, "removed");
  return {
    warnings: [
      ...present([
        count(removed, "externalReferences") > 0 &&
          message("word-to-pdf.external", { count: count(removed, "externalReferences") }),
        count(removed, "fields") > 0 && message("word-to-pdf.fields", { count: count(removed, "fields") }),
      ]),
      ...officeWarnings(report),
    ],
  };
}

export const wordToPdfOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/pdf",
  describe,
  explain: (problem) => (problem === "type-mismatch" ? message("word-to-pdf.mismatch") : undefined),
});
