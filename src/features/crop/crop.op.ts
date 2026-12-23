import type { PDFPage } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { isCropLargeEnough, normalizedCropToBox, normalizeRotation } from "../../pdf/geometry";
import type { CropMargins } from "../../pdf/types";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { cropOperation, message } from "./operation";

const MAX_LISTED_PAGES = 10;

function fits(page: PDFPage, crop: CropMargins): boolean {
  const { width, height } = page.getCropBox();
  const sideways = normalizeRotation(page.getRotation().angle) % 180 !== 0;
  const visual = sideways ? { width: height, height: width } : { width, height };
  return isCropLargeEnough({
    width: visual.width * (1 - crop.left - crop.right),
    height: visual.height * (1 - crop.top - crop.bottom),
  });
}

export default defineOperation(cropOperation, async ({ file, pageIndices, crop, outputName }, context) => {
  const document = await loadPdf(file);
  validatePageIndices(pageIndices, document.getPageCount());
  const indices = [...new Set(pageIndices)];

  // Check every page first, so the user learns about all of them at once.
  const tooSmall = indices.filter((index) => !fits(document.getPage(index), crop));
  if (tooSmall.length > 0) {
    const listed = tooSmall.slice(0, MAX_LISTED_PAGES).map((index) => index + 1).join(", ");
    const pages = tooSmall.length > MAX_LISTED_PAGES ? `${listed}…` : listed;
    throw invalidInput(message("crop.error.pages-too-small", { pages }));
  }

  indices.forEach((index, done) => {
    const page = document.getPage(index);
    const box = normalizedCropToBox(page.getCropBox(), crop, normalizeRotation(page.getRotation().angle));
    page.setCropBox(box.x, box.y, box.width, box.height);
    context.progress({
      phase: "processing",
      fraction: (done + 1) / indices.length,
      message: message("crop.progress", { current: done + 1, total: indices.length }),
    });
  });
  return savePdf(document, outputName, context);
});
