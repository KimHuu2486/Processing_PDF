import { PDFName, PDFNumber } from "@cantoo/pdf-lib";

import { formatPages } from "../../pdf/copyWarnings";
import { loadPdf, savePdf } from "../../pdf/document";
import { frameOf } from "../../pdf/pageFrame";
import { type Refit, refitPages } from "../../pdf/refitPage";
import { validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { fitOnPaper } from "./fit";
import { message, resizePagesOperation } from "./operation";

export default defineOperation(resizePagesOperation, async (input, context) => {
  const document = await loadPdf(input.file);
  const indices = [...new Set(input.pageIndices ?? document.getPageIndices())];
  validatePageIndices(indices, document.getPageCount());
  const cutOff: number[] = [];

  const refits = new Map(indices.map((index): [number, Refit] => {
    const page = document.getPage(index);
    const frame = frameOf(page);
    // Some large pages count in units of more than one point.
    const unit = page.node.lookupMaybe(PDFName.of("UserUnit"), PDFNumber)?.asNumber() ?? 1;
    const size = { width: input.size.width / unit, height: input.size.height / unit };
    const { isCutOff, ...refit } = fitOnPaper(frame, { ...input, size });
    if (isCutOff) cutOff.push(index + 1);
    return [index, refit];
  }));

  let done = 0;
  refitPages(document, refits, () => {
    done += 1;
    context.progress({
      phase: "processing",
      fraction: done / indices.length,
      message: message("page-size.resize-progress", { current: done, total: indices.length }),
    });
  });
  const output = await savePdf(document, input.outputName, context);
  return cutOff.length === 0
    ? output
    : { ...output, warnings: [message("page-size.warning.cut-off", { pages: formatPages(cutOff) })] };
});
