import { coreMessage, messagesOf } from "../../platform/messages";
import { commonWarnings, count, flag, part, present, serverToolOperation, type Report } from "../shared/serverTool";
import type vi from "./messages.vi";
import tool from "./tool";

export type SanitizeMessages = typeof vi;
const message = messagesOf<SanitizeMessages>();

const KINDS = [
  "javascript",
  "actions",
  "embeddedFiles",
  "multimedia",
  "xfa",
  "metadata",
  "privateData",
  "signatures",
  "hiddenLayers",
  "hiddenAnnotations",
  "externalReferences",
  "links",
] as const;

function describe(report: Report) {
  const removed = part(report, "removed");
  const found = KINDS.filter((kind) => count(removed, kind) > 0);
  return {
    notes: [
      ...found.map((kind) => message(`sanitize.removed-${kind}`, { count: count(removed, kind) })),
      ...present([
        found.length === 0 && message("sanitize.nothing"),
        flag(report, "layersFlattened") && message("sanitize.layers-merged"),
        flag(report, "encrypted") && coreMessage("core.server.keeps-password"),
      ]),
    ],
    warnings: [
      ...present([
        count(removed, "signatures") > 0 && message("sanitize.signature-lost"),
        flag(report, "structureRemoved") && message("sanitize.structure-removed"),
      ]),
      ...commonWarnings(report),
    ],
  };
}

export const sanitizeOperation = serverToolOperation({
  tool: tool.id,
  title: tool.title,
  mimeType: "application/pdf",
  describe,
});
