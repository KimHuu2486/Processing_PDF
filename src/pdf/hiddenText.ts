import {
  PDFArray, PDFDict, type PDFDocument, PDFHexString, PDFName, type PDFObject, type PDFPage, PDFRef, PDFStream, PDFString,
} from "@cantoo/pdf-lib";

import { decodeText } from "./bookmarks";
import { annotationsOf } from "./flattenAnnotations";
import { resolve } from "./pageResources";
import { reachableObjects } from "./reachable";
import { decodeStream, nameText } from "./streams";

const name = (value: string) => PDFName.of(value);
/** From an annotation to the page, to other annotations or to a whole document. */
const OUTWARD_KEYS = new Set(["Parent", "P", "Popup", "IRT", "Dest", "D", "AP", "Kids"].map(name));

/** Every text in a dictionary and what it holds, such as the notes and addresses of an annotation. */
export function textsIn(document: PDFDocument, root: PDFObject): string[] {
  const { context } = document;
  const texts: string[] = [];
  const pending = [root];
  const seen = new Set<PDFObject>();
  while (pending.length > 0) {
    const object = resolve(context, pending.pop());
    if (!object || seen.has(object)) continue;
    const text = decodeText(object);
    if (text !== undefined) {
      texts.push(text);
      continue;
    }
    seen.add(object);
    if (object instanceof PDFArray) pending.push(...object.asArray());
    else if (object instanceof PDFStream) {
      try {
        texts.push(new TextDecoder().decode(decodeStream(context, object).bytes));
      } catch {
        // Stored data in an unknown form is not text.
      }
    } else if (object instanceof PDFDict) {
      for (const [key, value] of object.entries()) if (!OUTWARD_KEYS.has(key)) pending.push(value);
    }
  }
  return texts;
}

/** What a form field holds, including values that its box does not show in full. */
export function fieldTexts(document: PDFDocument, widget: PDFDict): string[] {
  const texts: string[] = [];
  const seen = new Set<PDFObject>();
  let field: PDFObject | undefined = widget;
  while (field instanceof PDFDict && !seen.has(field)) {
    seen.add(field);
    for (const key of ["V", "DV", "RV"]) {
      const value = field.get(name(key));
      if (value) texts.push(...textsIn(document, value));
    }
    field = resolve(document.context, field.get(name("Parent")));
  }
  return texts;
}

const ALTERNATIVE = /\/(?:ActualText|Alt|E)\s*(\((?:\\[\s\S]|[^\\)])*\)|<[0-9a-fA-F\s]*>)/g;

/** Text for screen readers and copying that is written into the content of a page. */
export function alternativeTexts(document: PDFDocument, page: PDFPage): string[] {
  const { context } = document;
  const texts: string[] = [];
  const contents = page.node.get(name("Contents"));
  const roots = [contents, page.node.getInheritableAttribute(name("Resources")), ...annotationsOf(page).map(({ dict }) => dict.get(name("AP")))];
  const pending = [...roots];
  const seen = new Set<PDFObject>();
  while (pending.length > 0) {
    const object = resolve(context, pending.pop());
    if (!object || seen.has(object)) continue;
    seen.add(object);
    if (object instanceof PDFArray) pending.push(...object.asArray());
    else if (object instanceof PDFDict) {
      for (const [key, value] of object.entries()) {
        const text = ["ActualText", "Alt", "E"].includes(nameText(key) ?? "") ? decodeText(resolve(context, value)) : undefined;
        if (text !== undefined) texts.push(text);
        else if (key !== name("Parent") && key !== name("P")) pending.push(value);
      }
    } else if (object instanceof PDFStream) {
      pending.push(object.dict);
      const kind = nameText(resolve(context, object.dict.get(name("Subtype"))));
      if (kind === "Image" || object.dict.has(name("Length1"))) continue;
      try {
        const content = Array.from(decodeStream(context, object).bytes, (byte) => String.fromCharCode(byte)).join("");
        for (const [, literal] of content.matchAll(ALTERNATIVE)) {
          const inner = literal.slice(1, -1);
          texts.push((literal.startsWith("(") ? PDFString.of(inner) : PDFHexString.of(inner)).decodeText());
        }
      } catch {
        // Unreadable streams are dealt with when the page is copied.
      }
    }
  }
  return texts;
}

/** Empties every remaining text of the document that fails the test. */
export function blankTexts(document: PDFDocument, isQuote: (text: string) => boolean): void {
  const blank = (value: PDFObject) => {
    const text = decodeText(value);
    return text !== undefined && isQuote(text) ? PDFString.of("") : undefined;
  };
  for (const [ref, object] of reachableObjects(document)) {
    const replacement = blank(object);
    if (replacement) document.context.assign(ref, replacement);
    const pending = [object];
    while (pending.length > 0) {
      const next = pending.pop();
      if (next instanceof PDFArray) {
        next.asArray().forEach((value, index) => {
          const empty = blank(value);
          if (empty) next.set(index, empty);
          else if (!(value instanceof PDFRef)) pending.push(value);
        });
      } else if (next instanceof PDFDict || next instanceof PDFStream) {
        const dict = next instanceof PDFStream ? next.dict : next;
        for (const [key, value] of dict.entries()) {
          const empty = blank(value);
          if (empty) dict.set(key, empty);
          else if (!(value instanceof PDFRef)) pending.push(value);
        }
      }
    }
  }
}
