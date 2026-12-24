import { PDFArray, type PDFContext, PDFDict, PDFHexString, PDFName, type PDFObject, PDFString } from "@cantoo/pdf-lib";

import { resolve } from "./pageResources";

export interface NameTreeEntry {
  readonly key: PDFString | PDFHexString;
  /** As stored: usually a reference. */
  readonly value: PDFObject;
}

const KIDS = PDFName.of("Kids");
const NAMES = PDFName.of("Names");

/** Lists a name tree in stored order. Cycles and broken nodes are skipped. */
export function readNameTree(context: PDFContext, root: PDFObject | undefined): NameTreeEntry[] {
  const entries: NameTreeEntry[] = [];
  const seen = new Set<PDFObject>();
  const pending = [root];
  while (pending.length > 0) {
    const node = resolve(context, pending.pop());
    if (!(node instanceof PDFDict) || seen.has(node)) continue;
    seen.add(node);
    const pairs = resolve(context, node.get(NAMES));
    if (pairs instanceof PDFArray) {
      for (let index = 0; index + 1 < pairs.size(); index += 2) {
        const key = resolve(context, pairs.get(index));
        if (key instanceof PDFString || key instanceof PDFHexString) entries.push({ key, value: pairs.get(index + 1) });
      }
    }
    const kids = resolve(context, node.get(KIDS));
    if (kids instanceof PDFArray) pending.push(...kids.asArray().reverse());
  }
  return entries;
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return a.length - b.length;
}

/** Keys must be in byte order: readers search the tree, and qpdf rejects others. */
export function createNameTree(context: PDFContext, entries: readonly NameTreeEntry[]): PDFDict {
  const sorted = entries
    .map((entry) => ({ ...entry, bytes: entry.key.asBytes() }))
    .sort((a, b) => compareBytes(a.bytes, b.bytes));
  return context.obj({ Names: sorted.flatMap(({ key, value }) => [key, value]) });
}
