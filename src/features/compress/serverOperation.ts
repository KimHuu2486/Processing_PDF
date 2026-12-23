import { coreMessage } from "../../platform/messages";
import type { ServerOperation } from "../../platform/server";
import { commonWarnings, flag, present } from "../shared/serverTool";
import { message, type CompressInput } from "./operation";
import tool from "./tool";

/** Pages that the server takes for all three jobs. */
export const SERVER_MAX_PAGES = 100;

const PDF = "application/pdf";

export const compressOnServer: ServerOperation<CompressInput> = {
  tool: ({ forWeb, level }) => (forWeb ? "linearize" : level === "lossless" ? "optimize" : "compress"),
  title: tool.title,
  toRequest: ({ file, forWeb, level }) => ({
    file,
    options: forWeb || level === "lossless" ? undefined : { level },
  }),
  toOutput: ({ blob, report }, { forWeb, outputName }) => ({
    files: [{ name: outputName, mimeType: PDF, blob: new Blob([blob], { type: PDF }) }],
    title: forWeb ? message("compress.web-done") : undefined,
    notes: present([flag(report, "encrypted") && coreMessage("core.server.keeps-password")]),
    warnings: [
      ...present([report.changed === false && message("compress.not-smaller")]),
      ...commonWarnings(report),
    ],
  }),
};
