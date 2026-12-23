import { degrees, PDFDocument } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { normalizeRotation } from "../../pdf/geometry";
import { copySelectedPages } from "../../pdf/pageCopy";
import { validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, organizeOperation } from "./operation";

export default defineOperation(organizeOperation, async ({ file, pages, outputName }, context) => {
  const source = await loadPdf(file);
  const indices = pages.map(({ pageIndex }) => pageIndex);
  validatePageIndices(indices, source.getPageCount());
  const output = await PDFDocument.create();
  // One call for all pages, so that shared fonts and images are copied once.
  const { pages: copies, warnings } = await copySelectedPages(source, indices, output);

  copies.forEach((page, index) => {
    page.setRotation(degrees(normalizeRotation(page.getRotation().angle + pages[index].rotation)));
    output.addPage(page);
    context.progress({
      phase: "processing",
      fraction: (index + 1) / copies.length,
      message: message("organize.progress", { current: index + 1, total: copies.length }),
    });
  });
  return savePdf(
    output,
    outputName,
    context,
    warnings.map(({ code, pageIndex }) => ({ code, page: indices.indexOf(pageIndex) + 1 })),
  );
});
