import { degrees } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { normalizeRotation } from "../../pdf/geometry";
import { validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, rotateOperation } from "./operation";

export default defineOperation(rotateOperation, async ({ file, pages, outputName }, context) => {
  const document = await loadPdf(file);
  validatePageIndices(pages.map(({ pageIndex }) => pageIndex), document.getPageCount());
  pages.forEach(({ pageIndex, rotation }, done) => {
    const page = document.getPage(pageIndex);
    page.setRotation(degrees(normalizeRotation(page.getRotation().angle + rotation)));
    context.progress({
      phase: "processing",
      fraction: (done + 1) / pages.length,
      message: message("rotate.progress", { current: done + 1, total: pages.length }),
    });
  });
  return savePdf(document, outputName, context);
});
