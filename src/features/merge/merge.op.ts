import { PDFDocument } from "@cantoo/pdf-lib";

import type { CopyWarning } from "../../pdf/copyWarnings";
import { loadPdf, savePdf } from "../../pdf/document";
import { copySelectedPages } from "../../pdf/pageCopy";
import { defineOperation } from "../../platform/operation";
import { mergeOperation, message } from "./operation";

export default defineOperation(mergeOperation, async ({ files, outputName }, context) => {
  const output = await PDFDocument.create();
  const copyWarnings: CopyWarning[] = [];
  for (const [index, file] of files.entries()) {
    const source = await loadPdf(file);
    const firstPage = output.getPageCount() + 1;
    const { pages, warnings } = await copySelectedPages(source, source.getPageIndices(), output);
    for (const { code, pageIndex } of warnings) {
      copyWarnings.push({ code, page: firstPage + pageIndex });
    }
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
  return savePdf(output, outputName, context, copyWarnings);
});
