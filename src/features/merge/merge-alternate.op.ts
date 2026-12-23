import { PDFDocument } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { type CopiedPart, readExtras, restoreExtras } from "../../pdf/documentExtras";
import { copySelectedPages, type PageCopyResult } from "../../pdf/pageCopy";
import { defineOperation } from "../../platform/operation";
import { mergeAlternateOperation, message } from "./operation";

export default defineOperation(mergeAlternateOperation, async ({ sources, outputName }, context) => {
  const output = await PDFDocument.create({ updateMetadata: false });
  const copies: (PageCopyResult & { indices: number[]; part: CopiedPart; pageMap: Map<number, number> })[] = [];
  for (const [index, { file, reverse }] of sources.entries()) {
    const source = await loadPdf(file);
    const indices = source.getPageIndices();
    if (reverse) indices.reverse();
    const pageMap = new Map<number, number>();
    copies.push({
      ...(await copySelectedPages(source, indices, output)),
      indices,
      pageMap,
      part: { extras: readExtras(source), pageMap },
    });
    context.progress({
      phase: "processing",
      fraction: (index + 1) / sources.length,
      message: message("merge.alternate-progress", { file: index + 1, files: sources.length }),
    });
  }

  const longest = Math.max(...copies.map(({ pages }) => pages.length));
  for (let turn = 0; turn < longest; turn += 1) {
    for (const { pages, indices, pageMap } of copies) {
      if (turn >= pages.length) continue;
      pageMap.set(indices[turn], output.getPageCount());
      output.addPage(pages[turn]);
    }
  }
  const losses = restoreExtras(output, copies.map(({ part }) => part), { attachments: "keep" });
  const result = await savePdf(
    output,
    outputName,
    context,
    copies.flatMap(({ warnings, pageMap }) =>
      warnings.map(({ code, pageIndex }) => ({ code, page: (pageMap.get(pageIndex) ?? 0) + 1 }))),
  );
  return { ...result, warnings: [...(result.warnings ?? []), ...losses] };
});
