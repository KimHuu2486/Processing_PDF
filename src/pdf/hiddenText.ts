import {
  PDFArray, PDFDict, type PDFDocument, PDFName, type PDFObject, type PDFPage, PDFRawStream, PDFRef, PDFStream, PDFString,
} from "@cantoo/pdf-lib";

import { decodeText } from "./bookmarks";
import { join, stringBytes, type StringRange, visitOperators } from "./contentStream";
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

/** Resources by category, whose names the author of the file can choose. */
const CATEGORIES = new Set(["ColorSpace", "ExtGState", "Font", "Pattern", "Properties", "Shading", "XObject"]);

export interface UnseenContent {
  /** Text for screen readers and copying, and comments. */
  readonly texts: string[];
  /** Names of resources, tags and colors. */
  readonly names: string[];
  /** Stored data other than content, such as fonts and compressed pictures. */
  readonly data: Uint8Array[];
}

/** What a page carries besides what it shows. */
export function unseenContent(document: PDFDocument, page: PDFPage): UnseenContent {
  const { context } = document;
  const found = { texts: [] as string[], names: [] as string[], data: [] as Uint8Array[] };
  const readContent = (bytes: Uint8Array) => {
    const comments: StringRange[] = [];
    const add = (range: StringRange) => found.texts.push(textOf(stringBytes(bytes, range)));
    try {
      visitOperators(bytes, (operator, operands) => {
        for (const operand of operands) {
          if (operand.kind === "name") found.names.push(operand.value);
          // Only text that is shown comes in lists.
          else if (operator === "TJ") continue;
          else if (operand.kind === "compound") {
            found.names.push(...operand.names);
            operand.strings.forEach(add);
          } else if (operand.kind === "string" && !["Tj", "'", "\""].includes(operator)) add(operand);
        }
      }, undefined, comments);
    } catch {
      // Pages with unreadable content become images for that reason alone.
    }
    comments.forEach(({ start, end }) => found.texts.push(textOf(bytes.subarray(start + 1, end))));
  };

  const contents = resolve(context, page.node.get(name("Contents")));
  const parts = (contents instanceof PDFArray ? contents.asArray().map((item) => resolve(context, item)) : [contents]).filter((item) => item instanceof PDFStream);
  try {
    readContent(join(parts.map((part) => decodeStream(context, part as PDFStream).bytes), [10]));
  } catch {
    // The same.
  }
  const pending = [page.node.getInheritableAttribute(name("Resources")), ...annotationsOf(page).map(({ dict }) => dict.get(name("AP")))];
  const seen = new Set<PDFObject>();
  const glyphs = new Set<PDFObject>();
  while (pending.length > 0) {
    const object = resolve(context, pending.pop());
    if (!object || seen.has(object)) continue;
    seen.add(object);
    if (object instanceof PDFArray) {
      const items = object.asArray().map((item) => resolve(context, item));
      const kind = nameText(items[0]);
      // The names of printing inks.
      if (kind === "Separation" || kind === "DeviceN") {
        const inks = items[1] instanceof PDFArray ? items[1].asArray() : [items[1]];
        found.names.push(...inks.flatMap((ink) => nameText(resolve(context, ink)) ?? []));
      }
      pending.push(...items);
    } else if (object instanceof PDFDict) {
      for (const [key, value] of object.entries()) {
        const label = nameText(key) ?? "";
        const text = ["ActualText", "Alt", "E"].includes(label) ? decodeText(resolve(context, value)) : undefined;
        const inner = resolve(context, value);
        if (inner instanceof PDFDict && CATEGORIES.has(label)) found.names.push(...inner.keys().flatMap((item) => nameText(item) ?? []));
        if (inner instanceof PDFDict && label === "CharProcs") inner.values().forEach((item) => glyphs.add(resolve(context, item) as PDFObject));
        if (text !== undefined) found.texts.push(text);
        else if (key !== name("Parent") && key !== name("P")) pending.push(value);
      }
    } else if (object instanceof PDFStream) {
      pending.push(object.dict);
      const kind = nameText(resolve(context, object.dict.get(name("Subtype"))));
      try {
        const { bytes, imageFilter } = decodeStream(context, object);
        if (kind === "Form" || object.dict.has(name("PatternType")) || glyphs.has(object)) readContent(bytes);
        // The pixels of a picture that is not compressed as one hold no text.
        else if (kind !== "Image" || imageFilter) found.data.push(bytes);
      } catch {
        if (object instanceof PDFRawStream) found.data.push(object.contents);
      }
    }
  }
  return found;
}

/** As in strings of the PDF: UTF-16 with a mark, UTF-8 or single bytes. */
function textOf(bytes: Uint8Array): string {
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Says how the numbers of a font are to be read. Viewers need it, and it comes from a short public list. */
export const FONT_SYSTEM = PDFName.of("CIDSystemInfo");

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
          if (key === FONT_SYSTEM) continue;
          const empty = blank(value);
          if (empty) dict.set(key, empty);
          else if (!(value instanceof PDFRef)) pending.push(value);
        }
      }
    }
  }
}
