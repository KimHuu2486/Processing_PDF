import { PDFArray, PDFDict, type PDFDocument, PDFName, type PDFObject } from "@cantoo/pdf-lib";

import { resolve } from "./pageResources";
import { nameText } from "./streams";

/** True if a digital signature covers the file. Saving any change ends its validity. */
export function isSigned(document: PDFDocument): boolean {
  const { catalog, context } = document;
  const form = resolve(context, catalog.get(PDFName.of("AcroForm")));
  if (!(form instanceof PDFDict)) return false;
  const pending: (PDFObject | undefined)[] = [form.get(PDFName.of("Fields"))];
  const seen = new Set<PDFObject>();
  for (let value = pending.pop(); pending.length || value; value = pending.pop()) {
    const object = resolve(context, value);
    if (!object || seen.has(object)) continue;
    seen.add(object);
    if (object instanceof PDFArray) pending.push(...object.asArray());
    if (!(object instanceof PDFDict)) continue;
    const type = nameText(resolve(context, object.get(PDFName.of("FT"))));
    if (type === "Sig" && resolve(context, object.get(PDFName.of("V")))) return true;
    pending.push(object.get(PDFName.of("Kids")));
  }
  return false;
}
