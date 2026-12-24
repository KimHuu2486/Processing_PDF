import { loadPdf } from "../../pdf/document";
import { savePageSelection } from "../../pdf/savePageSelection";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, removePagesOperation } from "./operation";

export default defineOperation(removePagesOperation, async ({ file, pageIndices, outputName }, context) => {
  const source = await loadPdf(file);
  validatePageIndices(pageIndices, source.getPageCount());
  const removed = new Set(pageIndices);
  const kept = source.getPageIndices().filter((index) => !removed.has(index));
  if (kept.length === 0) throw invalidInput(message("remove-pages.error.all"));
  const { file: result, warnings } = await savePageSelection(
    source,
    kept,
    {
      name: outputName,
      attachments: "keep",
      onPage: (current, total) =>
        context.progress({
          phase: "processing",
          fraction: current / total,
          message: message("remove-pages.progress", { current, total }),
        }),
    },
    context,
  );
  return { files: [result], warnings };
});
