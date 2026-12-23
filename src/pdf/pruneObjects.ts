import { PDFArray, PDFDict, type PDFDocument, PDFInvalidObject, type PDFObject, PDFRef, PDFStream } from "@cantoo/pdf-lib";

/**
 * Deletes objects that nothing refers to. pdf-lib writes every object it holds,
 * so data that was only unlinked would stay in the file.
 */
export async function pruneObjects(document: PDFDocument): Promise<void> {
  await document.flush();
  const { context } = document;
  const { Root, Info, Encrypt, ID } = context.trailerInfo;
  const pending: (PDFObject | undefined)[] = [Root, Info, Encrypt, ID];
  const kept = new Set<PDFRef>();
  const seen = new Set<PDFObject>();
  while (pending.length > 0) {
    let object = pending.pop();
    if (object instanceof PDFRef) {
      if (kept.has(object)) continue;
      kept.add(object);
      object = context.lookup(object);
    }
    if (!object || seen.has(object)) continue;
    // Raw bytes that could not be parsed may refer to anything.
    if (object instanceof PDFInvalidObject) return;
    if (object instanceof PDFArray) {
      seen.add(object);
      pending.push(...object.asArray());
    } else if (object instanceof PDFDict || object instanceof PDFStream) {
      seen.add(object);
      pending.push(...(object instanceof PDFStream ? object.dict : object).values());
    }
  }
  for (const [ref] of context.enumerateIndirectObjects()) if (!kept.has(ref)) context.delete(ref);
}
