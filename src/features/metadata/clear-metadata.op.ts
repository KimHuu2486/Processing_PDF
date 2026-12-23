import { loadPdf, savePdf } from "../../pdf/document";
import { clearDetails } from "../../pdf/metadata";
import { defineOperation } from "../../platform/operation";
import { clearMetadataOperation, message } from "./operation";

export default defineOperation(clearMetadataOperation, async ({ file, outputName }, context) => {
  const document = await loadPdf(file);
  const { namesAuthors } = await clearDetails(document);
  const output = await savePdf(document, outputName, context);
  return { ...output, warnings: namesAuthors ? [message("metadata.warning.comment-authors")] : [] };
});
