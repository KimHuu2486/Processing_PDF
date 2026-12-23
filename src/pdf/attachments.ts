import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  type PDFDocument,
  PDFHexString,
  PDFName,
  type PDFObject,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
} from "@cantoo/pdf-lib";

import { decodeText } from "./bookmarks";
import { createNameTree, type NameTreeEntry, readNameTree } from "./nameTree";
import { sanitizeFileName } from "./naming";
import { resolve } from "./pageResources";

export interface Attachment {
  /** As stored in the PDF. Untrusted: it can hold a path. */
  readonly name: string;
  readonly description?: string;
  readonly mimeType?: string;
  /** Undefined if the data cannot be decoded. */
  readonly data: Uint8Array | undefined;
}

const name = (value: string) => PDFName.of(value);
const EMBEDDED_FILES = name("EmbeddedFiles");
const NAMES = name("Names");
/** Invisible characters, including those that reverse the text direction. */
const INVISIBLE = /[\p{Cc}\p{Cf}]/gu;
const FILE_KEYS = ["UF", "F", "Unix", "Mac", "DOS"];

function embeddedFilesRoot(document: PDFDocument): PDFObject | undefined {
  const names = resolve(document.context, document.catalog.get(NAMES));
  return names instanceof PDFDict ? names.get(EMBEDDED_FILES) : undefined;
}

/** Where to look: files of the document itself, or also those attached to pages as notes. */
export type AttachmentScope = "document" | "everywhere";

function* fileSpecifications(document: PDFDocument, scope: AttachmentScope): Generator<{ spec: PDFDict; key?: string }> {
  const { context } = document;
  for (const { key, value } of readNameTree(context, embeddedFilesRoot(document))) {
    const spec = resolve(context, value);
    if (spec instanceof PDFDict) yield { spec, key: key.decodeText() };
  }
  if (scope === "document") return;
  for (const page of document.getPages()) {
    const annotations = resolve(context, page.node.get(name("Annots")));
    for (const item of annotations instanceof PDFArray ? annotations.asArray() : []) {
      const annotation = resolve(context, item);
      if (!(annotation instanceof PDFDict)) continue;
      if (resolve(context, annotation.get(name("Subtype"))) !== name("FileAttachment")) continue;
      const spec = resolve(context, annotation.get(name("FS")));
      if (spec instanceof PDFDict) yield { spec };
    }
  }
}

function decode(stream: PDFStream): Uint8Array | undefined {
  try {
    return stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents();
  } catch {
    return undefined;
  }
}

/** Yields one file at a time, so that only one is decoded at once. */
export function* readAttachments(document: PDFDocument, scope: AttachmentScope): Generator<Attachment> {
  const { context } = document;
  const seen = new Set<PDFObject>();
  for (const { spec, key } of fileSpecifications(document, scope)) {
    const files = resolve(context, spec.get(name("EF")));
    if (!(files instanceof PDFDict)) continue;
    const stream = FILE_KEYS.map((entry) => resolve(context, files.get(name(entry)))).find(
      (value): value is PDFStream => value instanceof PDFStream,
    );
    if (!stream || seen.has(stream)) continue;
    seen.add(stream);
    const label = FILE_KEYS.map((entry) => decodeText(resolve(context, spec.get(name(entry))))).find(Boolean);
    const type = resolve(context, stream.dict.get(name("Subtype")));
    yield {
      name: label ?? key ?? "",
      description: decodeText(resolve(context, spec.get(name("Desc")))),
      mimeType: type instanceof PDFName ? type.decodeText() : undefined,
      data: decode(stream),
    };
  }
}

export function hasAttachments(document: PDFDocument, scope: AttachmentScope): boolean {
  return !fileSpecifications(document, scope).next().done;
}

/** A plain file name without directories, safe to save on every system. */
export function safeAttachmentName(raw: string, fallback: string): string {
  const base = raw.replace(INVISIBLE, "").split(/[/\\]/).at(-1)?.trim() ?? "";
  const extension = /[^.]\.([\p{L}\p{N}_-]{1,16})$/u.exec(base)?.[1].toLowerCase();
  // The sanitizer needs an extension; files without one lose the stand-in.
  if (!extension) return sanitizeFileName(base, fallback, ".bin").slice(0, -".bin".length);
  return sanitizeFileName(base, fallback, `.${extension}`);
}

/** Appends " (2)" and so on. Names that differ only in case collide on disk. */
export function uniqueNames(): (name: string) => string {
  const used = new Set<string>();
  return (wanted) => {
    const dot = wanted.lastIndexOf(".");
    const [base, extension] = dot > 0 ? [wanted.slice(0, dot), wanted.slice(dot)] : [wanted, ""];
    let candidate = wanted;
    for (let count = 2; used.has(candidate.toLowerCase()); count += 1) candidate = `${base} (${count})${extension}`;
    used.add(candidate.toLowerCase());
    return candidate;
  };
}

/** Adds files next to the ones the document has. Returns the names used. */
export function addAttachments(document: PDFDocument, attachments: Iterable<Attachment>): string[] {
  const { context, catalog } = document;
  const entries: NameTreeEntry[] = readNameTree(context, embeddedFilesRoot(document));
  const unique = uniqueNames();
  entries.forEach(({ key }) => unique(key.decodeText()));
  const added: string[] = [];
  for (const { name: raw, data, description, mimeType } of attachments) {
    if (!data) continue;
    const fileName = unique(safeAttachmentName(raw, "tep-dinh-kem"));
    added.push(fileName);
    const stream = context.flateStream(data, { Type: "EmbeddedFile", Params: { Size: data.length } });
    if (mimeType && /^[\w.+-]+\/[\w.+-]+$/.test(mimeType)) stream.dict.set(name("Subtype"), name(mimeType));
    const file = context.register(stream);
    const spec = context.obj({
      Type: "Filespec",
      // Old readers only know this entry, which cannot hold every letter.
      F: PDFString.of(asciiName(fileName)),
      UF: PDFHexString.fromText(fileName),
      EF: { F: file, UF: file },
    });
    if (description) spec.set(name("Desc"), PDFHexString.fromText(description));
    entries.push({ key: PDFHexString.fromText(fileName), value: context.register(spec) });
  }
  if (added.length === 0) return added;

  let names = resolve(context, catalog.get(NAMES));
  if (!(names instanceof PDFDict)) {
    names = context.obj({});
    catalog.set(NAMES, names);
  }
  const previous = (names as PDFDict).get(EMBEDDED_FILES);
  if (previous instanceof PDFRef) context.delete(previous);
  (names as PDFDict).set(EMBEDDED_FILES, context.register(createNameTree(context, entries)));
  return added;
}

function asciiName(value: string): string {
  return value
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\x20-\x7e]|[()\\]/g, "_");
}
