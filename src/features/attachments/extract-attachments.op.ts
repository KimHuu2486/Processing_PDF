import { readAttachments, safeAttachmentName, uniqueNames } from "../../pdf/attachments";
import { loadPdf } from "../../pdf/document";
import { invalidInput } from "../../pdf/validation";
import { JobError } from "../../platform/errors";
import type { OutputFile } from "../../platform/job";
import { defineOperation } from "../../platform/operation";
import { extractAttachmentsOperation, message } from "./operation";

// The stated type is not trusted: a browser must not open the file as a page.
const mimeType = "application/octet-stream";

export default defineOperation(extractAttachmentsOperation, async ({ file }, context) => {
  const document = await loadPdf(file);
  const unique = uniqueNames();
  const files: OutputFile[] = [];
  let damaged = 0;
  for (const { name, data } of readAttachments(document, "everywhere")) {
    if (!data) {
      damaged += 1;
      continue;
    }
    const safeName = unique(safeAttachmentName(name, "tep-dinh-kem"));
    files.push({ name: safeName, mimeType, blob: new Blob([data as Uint8Array<ArrayBuffer>], { type: mimeType }) });
    context.progress({
      phase: "processing",
      fraction: null,
      message: message("attachments.extract-progress", { current: files.length }),
    });
  }
  if (files.length === 0) {
    if (damaged === 0) throw invalidInput(message("attachments.error.none"));
    throw new JobError("corrupt-pdf", { message: message("attachments.error.damaged"), file: file.name });
  }
  return { files, warnings: damaged > 0 ? [message("attachments.warning.damaged", { count: damaged })] : [] };
});
