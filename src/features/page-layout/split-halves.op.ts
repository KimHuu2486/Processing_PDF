import { PDFArray, PDFDict, PDFDocument, PDFName, type PDFPage } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { readExtras, restoreExtras } from "../../pdf/documentExtras";
import type { PdfBox } from "../../pdf/geometry";
import { copySelectedPages } from "../../pdf/pageCopy";
import { wrapContent } from "../../pdf/pageContent";
import { frameOf, transformBox } from "../../pdf/pageFrame";
import { pruneObjects } from "../../pdf/pruneObjects";
import { validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, type SplitHalvesInput, splitHalvesOperation } from "./operation";

const INNER_BOXES = ["BleedBox", "TrimBox", "ArtBox"].map((key) => PDFName.of(key));

/** The first half is the left or the top one, as displayed. */
function halfOf(page: PDFPage, cut: SplitHalvesInput["cut"], isFirst: boolean): PdfBox {
  const { width, height, toPdf } = frameOf(page);
  return transformBox(
    toPdf,
    cut === "left-right"
      ? { x: isFirst ? 0 : width / 2, y: 0, width: width / 2, height }
      : { x: 0, y: isFirst ? height / 2 : 0, width, height: height / 2 },
  );
}

/** Keeps links, fields and notes whose centre is on this half. */
function keepAnnotationsIn(page: PDFPage, box: PdfBox): void {
  const { context } = page.doc;
  const annotations = page.node.Annots();
  if (!annotations) return;
  const kept = annotations.asArray().filter((item) => {
    const annotation = context.lookup(item);
    const rect = annotation instanceof PDFDict ? context.lookup(annotation.get(PDFName.of("Rect"))) : undefined;
    if (!(rect instanceof PDFArray) || rect.size() !== 4) return true;
    const { x, y, width, height } = rect.asRectangle();
    const [centerX, centerY] = [x + width / 2, y + height / 2];
    return centerX >= box.x && centerX < box.x + box.width && centerY >= box.y && centerY < box.y + box.height;
  });
  page.node.set(PDFName.of("Annots"), context.obj(kept));
}

export default defineOperation(splitHalvesOperation, async ({ file, pageIndices, cut, reverse, outputName }, context) => {
  const source = await loadPdf(file);
  const chosen = new Set(pageIndices ?? source.getPageIndices());
  validatePageIndices(chosen, source.getPageCount());
  const parts = source.getPageIndices().flatMap((index): { index: number; isFirst?: boolean }[] =>
    chosen.has(index)
      ? [{ index, isFirst: !reverse }, { index, isFirst: reverse }]
      : [{ index }]);
  const output = await PDFDocument.create({ updateMetadata: false });
  const { pages, warnings } = await copySelectedPages(source, parts.map(({ index }) => index), output);

  const pageMap = new Map<number, number>();
  pages.forEach((page, position) => {
    const { index, isFirst } = parts[position];
    output.addPage(page);
    if (!pageMap.has(index)) pageMap.set(index, position);
    if (isFirst !== undefined) {
      const box = halfOf(page, cut, isFirst);
      const clip = [box.x, box.y, box.width, box.height].map((value) => Number(value.toFixed(4)));
      wrapContent(page, `${clip.join(" ")} re W n`);
      keepAnnotationsIn(page, box);
      INNER_BOXES.forEach((key) => page.node.delete(key));
      page.setMediaBox(box.x, box.y, box.width, box.height);
      page.setCropBox(box.x, box.y, box.width, box.height);
    }
    context.progress({
      phase: "processing",
      fraction: (position + 1) / pages.length,
      message: message("page-layout.halves-progress", { current: position + 1, total: pages.length }),
    });
  });
  const losses = restoreExtras(output, [{ extras: readExtras(source), pageMap }], { attachments: "keep" });
  await pruneObjects(output);
  const result = await savePdf(
    output,
    outputName,
    context,
    warnings.map(({ code, pageIndex }) => ({ code, page: (pageMap.get(pageIndex) ?? 0) + 1 })),
  );
  return {
    ...result,
    warnings: [message("page-layout.warning.hidden-half"), ...(result.warnings ?? []), ...losses],
  };
});
