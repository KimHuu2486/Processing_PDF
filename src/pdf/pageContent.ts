import {
  decodePDFRawStream,
  PDFArray,
  PDFContentStream,
  type PDFContext,
  PDFDict,
  PDFName,
  type PDFObject,
  PDFPage,
  PDFRawStream,
  PDFRef,
  PDFStream,
} from "@cantoo/pdf-lib";

import { stateBalance } from "./contentStream";
import { frameOf, type Matrix, type PageFrame } from "./pageFrame";
import { resolve } from "./pageResources";

const name = (value: string) => PDFName.of(value);
const CONTENTS = name("Contents");
const RESOURCES = name("Resources");
const CATEGORIES = ["Font", "XObject", "ExtGState", "Pattern"].map(name);

/** The page's content streams as listed, which may be shared with other pages. */
function contentItems(page: PDFPage): PDFObject[] {
  const { context } = page.doc;
  const value = page.node.get(CONTENTS);
  const contents = resolve(context, value);
  const items = contents instanceof PDFArray ? contents.asArray() : contents && value ? [value] : [];
  return items.filter((item) => resolve(context, item) instanceof PDFStream);
}

function decodeStream(stream: PDFObject | undefined): Uint8Array {
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
  return stream instanceof PDFContentStream ? stream.getUnencodedContents() : new Uint8Array();
}

/** Decoded content streams of a page. Throws if one cannot be decoded. */
export function pageContentParts(page: PDFPage): Uint8Array[] {
  return contentItems(page).map((item) => decodeStream(resolve(page.doc.context, item)));
}

function balanceOf(page: PDFPage) {
  try {
    return stateBalance(pageContentParts(page));
  } catch {
    // Streams that this library cannot decode are kept as they are.
    return { missingSaves: 0, missingRestores: 0 };
  }
}

/**
 * Puts text around the existing content, so that nothing it leaves behind can
 * affect content added later.
 */
export function wrapContent(page: PDFPage, before = "", after = ""): void {
  const items = contentItems(page);
  const { context } = page.doc;
  const { missingSaves, missingRestores } = balanceOf(page);
  const stream = (text: string) => context.register(context.stream(text));
  page.node.set(
    CONTENTS,
    context.obj(
      items.length === 0
        ? []
        : [
            stream(`q ${before}\n${"q ".repeat(missingSaves)}\n`),
            ...items,
            stream(`\n${"Q ".repeat(missingRestores)}${after}Q\n`),
          ],
    ),
  );
}

/** Gives the page resources of its own, so that additions stay on this page. */
export function ownResources(page: PDFPage): PDFDict {
  const { context } = page.doc;
  const copyOf = (value: PDFObject | undefined): PDFDict => {
    const dict = resolve(context, value);
    const copy = context.obj({});
    if (dict instanceof PDFDict) dict.entries().forEach(([key, entry]) => copy.set(key, entry));
    return copy;
  };
  const resources = copyOf(page.node.getInheritableAttribute(RESOURCES));
  for (const category of CATEGORIES) {
    if (resources.has(category)) resources.set(category, copyOf(resources.get(category)));
  }
  page.node.set(RESOURCES, resources);
  return resources;
}

/** A page handle that is ready to draw on, in displayed coordinates. */
export type Canvas = PDFPage;

const num = (value: number) => Number(value.toFixed(5)).toString();
export const matrixOperator = (matrix: Matrix) => `${matrix.map(num).join(" ")} cm`;

/**
 * Draws over or under a page. Coordinates are those of the page frame, so the
 * result is upright and in the visible area on every page.
 */
export function drawOnPage(page: PDFPage, layer: "over" | "under", draw: (canvas: Canvas, frame: PageFrame) => void): void {
  const { context } = page.doc;
  const frame = frameOf(page);
  wrapContent(page);
  ownResources(page);
  const existing = (page.node.get(CONTENTS) as PDFArray).asArray();
  page.node.set(CONTENTS, context.obj([]));
  // pdf-lib wraps content on first use; the wrapping is already done.
  const node = page.node as unknown as { autoNormalizeCTM: boolean };
  const previous = node.autoNormalizeCTM;
  node.autoNormalizeCTM = false;
  try {
    draw(PDFPage.of(page.node, page.ref, page.doc), frame);
    page.node.normalizedEntries();
  } finally {
    node.autoNormalizeCTM = previous;
  }
  const drawn = (page.node.get(CONTENTS) as PDFArray).asArray();
  const placed = [
    context.register(context.stream(`q ${matrixOperator(frame.toPdf)}\n`)),
    ...drawn,
    context.register(context.stream("\nQ\n")),
  ];
  page.node.set(CONTENTS, context.obj(layer === "over" ? [...existing, ...placed] : [...placed, ...existing]));
}

/** A drawing that is stored once and can be placed many times. */
export interface Stamp {
  readonly ref: PDFRef;
  readonly width: number;
  readonly height: number;
}

export function createStamp(
  page: PDFPage,
  size: { width: number; height: number },
  /** How far drawings may reach beyond the size, as accents do. */
  overflow: number,
  draw: (canvas: Canvas) => void,
): Stamp {
  const { doc } = page;
  const { context } = doc;
  const scratch = PDFPage.create(doc);
  draw(scratch);
  const parts = pageContentParts(scratch);
  const resources = scratch.node.Resources() ?? context.obj({});
  for (const item of contentItems(scratch)) if (item instanceof PDFRef) context.delete(item);
  context.delete(scratch.ref);
  const form = createForm(context, parts, resources, [-overflow, -overflow, size.width + overflow, size.height + overflow]);
  return { ref: form, ...size };
}

/** Registers a form XObject made of content streams. */
export function createForm(
  context: PDFContext,
  parts: readonly Uint8Array[],
  resources: PDFObject,
  bbox: readonly [number, number, number, number],
  extra: Record<string, PDFObject> = {},
): PDFRef {
  const length = parts.reduce((sum, part) => sum + part.length + 1, 0);
  const content = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    content.set(part, offset);
    offset += part.length;
    content[offset] = 10;
    offset += 1;
  }
  const form = context.flateStream(content, { Type: "XObject", Subtype: "Form", FormType: 1, BBox: [...bbox] });
  form.dict.set(RESOURCES, resources);
  for (const [key, value] of Object.entries(extra)) form.dict.set(name(key), value);
  return context.register(form);
}

/** Name of a resource on this canvas, added on first use. */
export function addXObject(canvas: Canvas, ref: PDFRef): PDFName {
  return canvas.node.newXObject("Fm", ref);
}

export function addOpacity(canvas: Canvas, opacity: number): PDFName {
  const { context } = canvas.doc;
  return canvas.node.newExtGState("GS", context.obj({ Type: "ExtGState", ca: opacity, CA: opacity }));
}

