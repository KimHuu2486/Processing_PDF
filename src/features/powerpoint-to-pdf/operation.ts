import { messagesOf } from "../../platform/messages";
import { count, officeWarnings, part, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type PowerpointToPdfMessages = typeof vi;
const message = messagesOf<PowerpointToPdfMessages>();

function describe(report: Report) {
  const removed = part(report, "removed");
  return {
    warnings: [
      ...present([
        count(removed, "externalReferences") > 0 &&
          message("powerpoint-to-pdf.external", { count: count(removed, "externalReferences") }),
      ]),
      ...officeWarnings(report),
    ],
  };
}

export const powerpointToPdfOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/pdf",
  describe,
  explain: (problem) => (problem === "type-mismatch" ? message("powerpoint-to-pdf.mismatch") : undefined),
});
