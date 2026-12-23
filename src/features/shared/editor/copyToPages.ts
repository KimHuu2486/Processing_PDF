import type { PDFDocumentProxy } from "pdfjs-dist";

import { type Box, fitBox, type Size } from "./boxMath";
import type { EditorObject } from "./useEditorObjects";

/** Size of a page as displayed, in points. */
export async function readPageSize(document: PDFDocumentProxy, pageIndex: number): Promise<Size> {
  const { width, height } = (await document.getPage(pageIndex + 1)).getViewport({ scale: 1 });
  return { width, height };
}

export const isSamePlace = (a: Box, b: Box) =>
  (["x", "y", "width", "height"] as const).every((side) => Math.abs(a[side] - b[side]) < 1);

/**
 * The same object at the same place of every other page. Smaller pages move it inside their edges.
 * Pages that have an object of `existing` at that place get none, so that asking twice adds nothing.
 */
export async function copyToPages<T extends EditorObject>(
  document: PDFDocumentProxy,
  object: T,
  existing: readonly EditorObject[] = [],
): Promise<T[]> {
  const copies: T[] = [];
  for (let pageIndex = 0; pageIndex < document.numPages; pageIndex += 1) {
    if (pageIndex === object.pageIndex) continue;
    const size = await readPageSize(document, pageIndex);
    const box = fitBox(object.box, size);
    if (existing.some((other) => other.pageIndex === pageIndex && isSamePlace(other.box, box))) continue;
    copies.push({ ...object, id: crypto.randomUUID(), pageIndex, box });
  }
  return copies;
}
