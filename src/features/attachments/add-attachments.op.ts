import { addAttachments, type Attachment } from "../../pdf/attachments";
import { loadPdf, savePdf } from "../../pdf/document";
import { describeError, JobError } from "../../platform/errors";
import { coreMessage } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { addAttachmentsOperation } from "./operation";

export default defineOperation(addAttachmentsOperation, async ({ file, attachments, outputName }, context) => {
  const document = await loadPdf(file);
  const added: Attachment[] = [];
  for (const { name, blob } of attachments) {
    try {
      added.push({ name, mimeType: blob.type, data: new Uint8Array(await blob.arrayBuffer()) });
    } catch (error) {
      throw new JobError("invalid-input", {
        message: coreMessage("core.input.unreadable"),
        file: name,
        diagnostic: describeError(error),
      });
    }
  }
  addAttachments(document, added);
  return savePdf(document, outputName, context);
});
