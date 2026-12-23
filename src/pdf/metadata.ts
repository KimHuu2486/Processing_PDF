import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  type PDFDocument,
  PDFHexString,
  PDFName,
  type PDFObject,
  PDFRawStream,
  PDFStream,
  PDFString,
} from "@cantoo/pdf-lib";

import { hasAttachments } from "./attachments";
import { decodeText } from "./bookmarks";
import { DETAIL_KEYS, type DetailKey, type EditableDetails } from "./detailKeys";
import { stripJpegMetadata } from "./imageOrientation";
import { frameOf } from "./pageFrame";
import { resolve } from "./pageResources";
import { pruneObjects } from "./pruneObjects";

export interface DocumentDetails extends EditableDetails {
  /** ISO 8601. */
  readonly creationDate?: string;
  readonly modificationDate?: string;
  /** Entries that other apps added. */
  readonly custom: ReadonlyArray<{ readonly key: string; readonly value: string }>;
  readonly pdfVersion: string;
  /** In bytes. */
  readonly fileSize: number;
  readonly pageCount: number;
  /** As displayed, in points, with the most common size first. */
  readonly pageSizes: ReadonlyArray<{ readonly width: number; readonly height: number; readonly count: number }>;
  readonly hasForm: boolean;
  readonly hasAttachments: boolean;
  /** Has structure for screen readers. */
  readonly isTagged: boolean;
}

const name = (value: string) => PDFName.of(value);
const METADATA = name("Metadata");
const INFO_NAMES: Record<DetailKey, string> = {
  title: "Title", author: "Author", subject: "Subject", keywords: "Keywords", creator: "Creator", producer: "Producer",
};
const STANDARD_ENTRIES = new Set([...Object.values(INFO_NAMES), "CreationDate", "ModDate", "Trapped"]);

function infoOf({ context }: PDFDocument): PDFDict | undefined {
  const info = resolve(context, context.trailerInfo.Info);
  return info instanceof PDFDict ? info : undefined;
}

function decodeStream(stream: PDFObject | undefined): string {
  if (!(stream instanceof PDFStream)) return "";
  try {
    const bytes = stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents();
    const encoding = bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : "utf-8";
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return "";
  }
}

const xmpOf = (document: PDFDocument) => decodeStream(resolve(document.context, document.catalog.get(METADATA)));

// --- XMP ----------------------------------------------------------------------

const XMP_NAMES: Record<DetailKey, string> = {
  title: "dc:title", author: "dc:creator", subject: "dc:description", keywords: "pdf:Keywords",
  creator: "xmp:CreatorTool", producer: "pdf:Producer",
};
/** Written by this module, or without a value of their own. */
const KNOWN_XMP = new Set([
  ...Object.values(XMP_NAMES), "dc:subject", "dc:format", "xmp:CreateDate", "xmp:ModifyDate", "xmp:MetadataDate",
  "xmpMM:DocumentID", "xmpMM:InstanceID", "pdf:PDFVersion", "x:xmpmeta", "x:xmptk", "xml:lang",
]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const unescapeXml = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (match, hex?: string, decimal?: string, entity?: string) => {
    if (entity) return ENTITIES[entity] ?? match;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
const escapeXml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character] ?? character);

/** Reads one property, written as an element, a list or an attribute. */
function xmpValue(xmp: string, property: string): string | undefined {
  const element = new RegExp(`<${property}(?:\\s[^>]*)?>([\\s\\S]*?)</${property}>`).exec(xmp)?.[1];
  if (element !== undefined) {
    const items = [...element.matchAll(/<rdf:li(?:\s[^>]*)?>([\s\S]*?)<\/rdf:li>/g)].map((match) => match[1].trim());
    // Translations of one title are alternatives; several authors belong together.
    const text = items.length === 0 ? element : /<rdf:Alt/.test(element) ? items[0] : items.join(", ");
    return unescapeXml(text.replace(/<[^>]*>/g, "").trim()) || undefined;
  }
  const attribute = new RegExp(`\\s${property}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(xmp);
  return attribute ? unescapeXml(attribute[1] ?? attribute[2]) || undefined : undefined;
}

function hasForeignXmp(xmp: string): boolean {
  const properties = [...xmp.matchAll(/<([\w-]+:[\w-]+)|\s([\w-]+:[\w-]+)\s*=/g)].map((match) => match[1] ?? match[2]);
  return properties.some((property) => !/^(xmlns|rdf):/.test(property) && !KNOWN_XMP.has(property));
}

function createXmp(details: EditableDetails, created: string | undefined, modified: string | undefined): string {
  const element = (tag: string, value: string | undefined) => (value ? `<${tag}>${escapeXml(value)}</${tag}>` : "");
  const list = (tag: string, kind: string, items: readonly string[], attributes = "") =>
    items.length === 0
      ? ""
      : `<${tag}><rdf:${kind}>${items.map((item) => `<rdf:li${attributes}>${escapeXml(item)}</rdf:li>`).join("")}</rdf:${kind}></${tag}>`;
  const some = (value: string | undefined) => (value ? [value] : []);
  const defaultLanguage = ' xml:lang="x-default"';
  const words = (details.keywords ?? "").split(/[,;]/).map((word) => word.trim()).filter(Boolean);
  return [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">',
    "<dc:format>application/pdf</dc:format>",
    list("dc:title", "Alt", some(details.title), defaultLanguage),
    list("dc:creator", "Seq", some(details.author)),
    list("dc:description", "Alt", some(details.subject), defaultLanguage),
    list("dc:subject", "Bag", words),
    element("pdf:Keywords", details.keywords),
    element("pdf:Producer", details.producer),
    element("xmp:CreatorTool", details.creator),
    element("xmp:CreateDate", created),
    element("xmp:ModifyDate", modified),
    element("xmp:MetadataDate", modified),
    "</rdf:Description></rdf:RDF></x:xmpmeta>",
    '<?xpacket end="w"?>',
  ].filter(Boolean).join("\n");
}

// --- Reading ------------------------------------------------------------------

function dateOf(value: PDFObject | undefined): string | undefined {
  if (!(value instanceof PDFString || value instanceof PDFHexString)) return undefined;
  try {
    return value.decodeDate().toISOString();
  } catch {
    return undefined;
  }
}

/** The Info dictionary decides; XMP fills in what it lacks. */
function readEditable(document: PDFDocument): EditableDetails {
  const info = infoOf(document);
  const xmp = xmpOf(document);
  const details: EditableDetails = {};
  for (const key of DETAIL_KEYS) {
    const value = decodeText(resolve(document.context, info?.get(name(INFO_NAMES[key])))) || xmpValue(xmp, XMP_NAMES[key]);
    if (value) details[key] = value;
  }
  return details;
}

export function readDetails(document: PDFDocument, fileSize: number): DocumentDetails {
  const { context, catalog } = document;
  const info = infoOf(document);
  const sizes = new Map<string, { width: number; height: number; count: number }>();
  for (const page of document.getPages()) {
    const frame = frameOf(page);
    const [width, height] = [frame.width, frame.height].map((side) => Number(side.toFixed(2)));
    const entry = sizes.get(`${width}x${height}`) ?? { width, height, count: 0 };
    entry.count += 1;
    sizes.set(`${width}x${height}`, entry);
  }
  const custom = (info?.entries() ?? []).flatMap(([key, value]) => {
    const label = key.decodeText();
    const text = decodeText(resolve(context, value));
    return STANDARD_ENTRIES.has(label) || text === undefined ? [] : [{ key: label, value: text }];
  });
  const form = resolve(context, catalog.get(name("AcroForm")));
  const fields = form instanceof PDFDict ? resolve(context, form.get(name("Fields"))) : undefined;
  const version = resolve(context, catalog.get(name("Version")));
  return {
    ...readEditable(document),
    creationDate: dateOf(resolve(context, info?.get(name("CreationDate")))),
    modificationDate: dateOf(resolve(context, info?.get(name("ModDate")))),
    custom,
    pdfVersion: version instanceof PDFName ? version.decodeText() : context.header.getVersionString(),
    fileSize,
    pageCount: document.getPageCount(),
    pageSizes: [...sizes.values()].sort((a, b) => b.count - a.count),
    hasForm: fields instanceof PDFArray && fields.size() > 0,
    hasAttachments: hasAttachments(document, "everywhere"),
    isTagged: catalog.has(name("StructTreeRoot")),
  };
}

// --- Writing ------------------------------------------------------------------

/**
 * Changes the given details; an empty text removes one. Info and XMP are both
 * written from the same values. Returns true if XMP of other apps was dropped.
 */
export async function writeDetails(document: PDFDocument, changes: EditableDetails, now: Date): Promise<boolean> {
  const { context, catalog } = document;
  const details = { ...readEditable(document), ...changes };
  const droppedForeign = hasForeignXmp(xmpOf(document));
  const created = dateOf(resolve(context, infoOf(document)?.get(name("CreationDate"))));

  let info = infoOf(document);
  if (!info) {
    info = context.obj({});
    context.trailerInfo.Info = context.register(info);
  }
  for (const key of DETAIL_KEYS) {
    const value = details[key]?.trim();
    if (value) info.set(name(INFO_NAMES[key]), PDFHexString.fromText(value));
    else info.delete(name(INFO_NAMES[key]));
    details[key] = value;
  }
  info.set(name("ModDate"), PDFString.fromDate(now));
  // XMP is stored as plain text, so that other apps can find it.
  const xmp = new TextEncoder().encode(createXmp(details, created, now.toISOString()));
  catalog.set(METADATA, context.register(context.stream(xmp, { Type: "Metadata", Subtype: "XML" })));
  await pruneObjects(document);
  return droppedForeign;
}

const PRIVATE_KEYS = [METADATA, name("PieceInfo"), name("LastModified")];

/** Removes details of the document, its pages and its pictures from the file. */
export async function clearDetails(document: PDFDocument): Promise<{ namesAuthors: boolean }> {
  const { context } = document;
  delete context.trailerInfo.Info;
  // Identifies the file across versions.
  delete context.trailerInfo.ID;
  let namesAuthors = false;
  const seen = new Set<PDFObject>();
  const clear = (value: PDFObject) => {
    const pending = [value];
    while (pending.length > 0) {
      const object = pending.pop();
      if (!object || seen.has(object)) continue;
      seen.add(object);
      if (object instanceof PDFArray) {
        pending.push(...object.asArray());
        continue;
      }
      const dict = object instanceof PDFStream ? object.dict : object;
      if (!(dict instanceof PDFDict)) continue;
      PRIVATE_KEYS.forEach((key) => dict.delete(key));
      pending.push(...dict.values());
    }
  };
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    clear(object);
    if (object instanceof PDFRawStream && resolve(context, object.dict.get(name("Subtype"))) === name("Image")) {
      const filter = resolve(context, object.dict.get(name("Filter")));
      const only = filter instanceof PDFArray && filter.size() === 1 ? resolve(context, filter.get(0)) : filter;
      if (only === name("DCTDecode")) context.assign(ref, withoutPhotoDetails(object));
    }
  }
  for (const page of document.getPages()) {
    const annotations = resolve(context, page.node.get(name("Annots")));
    for (const item of annotations instanceof PDFArray ? annotations.asArray() : []) {
      const annotation = resolve(context, item);
      if (!(annotation instanceof PDFDict)) continue;
      // On form fields the same entry is the name of the field.
      const isField = resolve(context, annotation.get(name("Subtype"))) === name("Widget");
      if (!isField && decodeText(resolve(context, annotation.get(name("T"))))) namesAuthors = true;
    }
  }
  await pruneObjects(document);
  return { namesAuthors };
}

/** Camera, place and app data in a JPG. Colour information is kept. */
function withoutPhotoDetails(stream: PDFRawStream): PDFRawStream {
  try {
    const { contents, dict } = stream;
    const bytes = contents.buffer.slice(contents.byteOffset, contents.byteOffset + contents.byteLength) as ArrayBuffer;
    return PDFRawStream.of(dict, new Uint8Array(stripJpegMetadata(bytes)));
  } catch {
    return stream;
  }
}
