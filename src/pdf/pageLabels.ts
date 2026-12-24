import { PDFArray, PDFDict, type PDFDocument, PDFName, PDFNumber, type PDFObject } from "@cantoo/pdf-lib";

import { resolve } from "./pageResources";

const PAGE_LABELS = PDFName.of("PageLabels");

/**
 * Moves label ranges (such as i, ii, 1, 2) to new page positions. `moved` maps
 * the first page of a range to its new index. Does nothing without labels.
 */
export function movePageLabels(document: PDFDocument, moved: (pageIndex: number) => number): void {
  const { context, catalog } = document;
  const ranges: [number, PDFObject][] = [];
  const seen = new Set<PDFObject>();
  const pending = [catalog.get(PAGE_LABELS)];
  while (pending.length > 0) {
    const node = resolve(context, pending.pop());
    if (!(node instanceof PDFDict) || seen.has(node)) continue;
    seen.add(node);
    const pairs = resolve(context, node.get(PDFName.of("Nums")));
    for (let index = 0; pairs instanceof PDFArray && index + 1 < pairs.size(); index += 2) {
      const key = resolve(context, pairs.get(index));
      if (key instanceof PDFNumber) ranges.push([key.asNumber(), pairs.get(index + 1)]);
    }
    const kids = resolve(context, node.get(PDFName.of("Kids")));
    if (kids instanceof PDFArray) pending.push(...kids.asArray());
  }
  if (ranges.length === 0) return;
  ranges.sort(([a], [b]) => a - b);
  // The tree must always describe page 0.
  const Nums = ranges.flatMap(([start, label]) => [PDFNumber.of(start === 0 ? 0 : moved(start)), label]);
  catalog.set(PAGE_LABELS, context.obj({ Nums }));
}
