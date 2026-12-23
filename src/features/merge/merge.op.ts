import { PDFDocument } from "pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { defineOperation } from "../../platform/operation";
import { mergeOperation, message } from "./operation";

export default defineOperation(mergeOperation, async ({ files, outputName }, context) => {
  const output = await PDFDocument.create();
  for (const [index, file] of files.entries()) {
    const source = await loadPdf(file);
    const pages = await output.copyPages(source, source.getPageIndices());
    pages.forEach((page, pageIndex) => {
      output.addPage(page);
      context.progress({
        phase: "processing",
        fraction: (index + (pageIndex + 1) / pages.length) / files.length,
        message: message("merge.progress", {
          file: index + 1,
          files: files.length,
          page: pageIndex + 1,
          pages: pages.length,
        }),
      });
    });
  }
  return savePdf(output, outputName, context);
});
