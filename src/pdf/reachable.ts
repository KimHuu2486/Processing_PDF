import { PDFArray, PDFDict, type PDFDocument, type PDFObject, PDFRef, PDFStream } from "@cantoo/pdf-lib";

/** Every numbered object that the document still refers to. */
export function reachableObjects({ context }: PDFDocument): Map<PDFRef, PDFObject> {
  const { Root, Info, Encrypt, ID } = context.trailerInfo;
  const pending = [Root, Info, Encrypt, ID].filter((value) => value !== undefined);
  const found = new Map<PDFRef, PDFObject>();
  const seen = new Set<PDFObject>();
  for (let value = pending.pop(); value; value = pending.pop()) {
    let object: PDFObject | undefined = value;
    if (value instanceof PDFRef) {
      if (found.has(value)) continue;
      object = context.lookup(value);
      if (!object) continue;
      found.set(value, object);
    }
    if (seen.has(object)) continue;
    seen.add(object);
    if (object instanceof PDFRef) pending.push(object);
    else if (object instanceof PDFArray) pending.push(...object.asArray());
    else if (object instanceof PDFStream) pending.push(object.dict);
    else if (object instanceof PDFDict) pending.push(...object.values());
  }
  return found;
}

/** Removes what nothing refers to; pdf-lib would write it all the same. */
export function dropUnreachable(document: PDFDocument): void {
  const reachable = reachableObjects(document);
  for (const [ref] of document.context.enumerateIndirectObjects()) {
    if (!reachable.has(ref)) document.context.delete(ref);
  }
}
