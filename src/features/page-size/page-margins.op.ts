import { loadPdf, savePdf } from "../../pdf/document";
import { frameOf } from "../../pdf/pageFrame";
import { type Refit, refitPages } from "../../pdf/refitPage";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { addMargins } from "./fit";
import { message, pageMarginsOperation } from "./operation";

export default defineOperation(pageMarginsOperation, async (input, context) => {
  const document = await loadPdf(input.file);
  const indices = [...new Set(input.pageIndices ?? document.getPageIndices())];
  validatePageIndices(indices, document.getPageCount());

  const refits = new Map(indices.map((index): [number, Refit] => {
    const refit = addMargins(frameOf(document.getPage(index)), input);
    if (!refit) throw invalidInput(message("page-size.error.page-too-small", { page: index + 1 }));
    return [index, refit];
  }));

  let done = 0;
  refitPages(document, refits, () => {
    done += 1;
    context.progress({
      phase: "processing",
      fraction: done / indices.length,
      message: message("page-size.margins-progress", { current: done, total: indices.length }),
    });
  });
  return savePdf(document, input.outputName, context);
});
