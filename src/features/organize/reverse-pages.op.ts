import { loadPdf } from "../../pdf/document";
import { savePageSelection } from "../../pdf/savePageSelection";
import { defineOperation } from "../../platform/operation";
import { message, reversePagesOperation } from "./operation";

export default defineOperation(reversePagesOperation, async ({ file, outputName }, context) => {
  const source = await loadPdf(file);
  const { file: result, warnings } = await savePageSelection(
    source,
    source.getPageIndices().reverse(),
    {
      name: outputName,
      attachments: "keep",
      onPage: (current, total) =>
        context.progress({
          phase: "processing",
          fraction: current / total,
          message: message("organize.reverse-progress", { current, total }),
        }),
    },
    context,
  );
  return { files: [result], warnings };
});
