import { loadPdf } from "../../pdf/document";
import { savePageSelection } from "../../pdf/savePageSelection";
import { defineOperation } from "../../platform/operation";
import { extractPagesOperation, message } from "./operation";

export default defineOperation(extractPagesOperation, async ({ file, pageIndices, outputName }, context) => {
  const { file: result, warnings } = await savePageSelection(
    await loadPdf(file),
    pageIndices,
    {
      name: outputName,
      // Attachments belong to the whole document and may cover other pages.
      attachments: "drop",
      onPage: (current, total) =>
        context.progress({
          phase: "processing",
          fraction: current / total,
          message: message("extract-pages.progress", { current, total }),
        }),
    },
    context,
  );
  return { files: [result], warnings };
});
