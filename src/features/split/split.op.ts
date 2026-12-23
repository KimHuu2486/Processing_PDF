import { PDFDocument } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { copySelectedPages } from "../../pdf/pageCopy";
import { validatePageRange } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, splitOperation } from "./operation";

export default defineOperation(splitOperation, async ({ file, range, outputName }, context) => {
  const source = await loadPdf(file);
  const { start, end } = validatePageRange(range, source.getPageCount());
  const indices = Array.from({ length: end - start + 1 }, (_, index) => start - 1 + index);
  const output = await PDFDocument.create();
  const { pages, warnings } = await copySelectedPages(source, indices, output);

  pages.forEach((page, index) => {
    output.addPage(page);
    context.progress({
      phase: "processing",
      fraction: (index + 1) / pages.length,
      message: message("split.progress", { page: start + index, end }),
    });
  });
  return savePdf(
    output,
    outputName,
    context,
    warnings.map(({ code, pageIndex }) => ({ code, page: pageIndex - start + 2 })),
  );
});
