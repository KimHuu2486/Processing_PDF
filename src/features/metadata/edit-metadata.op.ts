import { loadPdf, savePdf } from "../../pdf/document";
import { writeDetails } from "../../pdf/metadata";
import { defineOperation } from "../../platform/operation";
import { editMetadataOperation, message } from "./operation";

export default defineOperation(editMetadataOperation, async ({ file, details, outputName }, context) => {
  const document = await loadPdf(file);
  const droppedForeign = await writeDetails(document, details, new Date());
  const output = await savePdf(document, outputName, context);
  return { ...output, warnings: droppedForeign ? [message("metadata.warning.extra-details")] : [] };
});
