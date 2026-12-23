import { type PDFDocument, PDFName, PDFStream } from "@cantoo/pdf-lib";

import { resolve } from "./pageResources";
import { decodeStream } from "./streams";

const METADATA = PDFName.of("Metadata");

/** Removes the statement that a file follows PDF/A, the archive standard. Returns true if there was one. */
export function removeArchiveClaim(document: PDFDocument): boolean {
  const { context, catalog } = document;
  const stream = resolve(context, catalog.get(METADATA));
  if (!(stream instanceof PDFStream)) return false;
  let xmp: string;
  try {
    xmp = new TextDecoder().decode(decodeStream(context, stream).bytes);
  } catch {
    return false;
  }
  const without = xmp
    .replace(/<pdfaid:(\w+)(?:\s[^>]*)?>[\s\S]*?<\/pdfaid:\1>/g, "")
    .replace(/\spdfaid:\w+\s*=\s*(?:"[^"]*"|'[^']*')/g, "");
  if (without === xmp) return false;
  const metadata = context.stream(new TextEncoder().encode(without), { Type: "Metadata", Subtype: "XML" });
  catalog.set(METADATA, context.register(metadata));
  return true;
}
