import type { PDFDocumentProxy } from "pdfjs-dist";

import { fitBox, type Size } from "./boxMath";
import type { EditorObject } from "./useEditorObjects";

/** Size of a page as displayed, in points. */
export async function readPageSize(document: PDFDocumentProxy, pageIndex: number): Promise<Size> {
  const { width, height } = (await document.getPage(pageIndex + 1)).getViewport({ scale: 1 });
  return { width, height };
}

/** The same object at the same place of every other page. Smaller pages move it inside their edges. */
export async function copyToPages<T extends EditorObject>(document: PDFDocumentProxy, object: T): Promise<T[]> {
  const copies: T[] = [];
  for (let pageIndex = 0; pageIndex < document.numPages; pageIndex += 1) {
    if (pageIndex === object.pageIndex) continue;
    const size = await readPageSize(document, pageIndex);
    copies.push({ ...object, id: crypto.randomUUID(), pageIndex, box: fitBox(object.box, size) });
  }
  return copies;
}
