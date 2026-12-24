import { PDFArray, PDFBool, PDFDict, type PDFDocument, PDFName, PDFNumber, type PDFObject, PDFRef, PDFStream } from "@cantoo/pdf-lib";

import { stateBalance } from "./contentStream";
import type { PdfBox } from "./geometry";
import { copySelectedPages } from "./pageCopy";
import { createForm, matrixOperator, ownResources, pageContentParts } from "./pageContent";
import { applyMatrix, combineMatrices, frameOf, type Matrix, transformBox } from "./pageFrame";
import { resolve } from "./pageResources";

/** A whole page as one drawing, upright, with its lower left corner at 0, 0. */
export interface PageForm {
  readonly ref: PDFRef;
  readonly width: number;
  readonly height: number;
}

/** What pages lose when they become drawings. */
export interface FormLosses {
  links: boolean;
  fields: boolean;
  /** Fields without a stored appearance are not visible in the drawing. */
  undrawnFields: boolean;
  notes: boolean;
}

export class UnreadablePageError extends Error {
  constructor(readonly pageNumber: number, options?: ErrorOptions) {
    super(`content of page ${pageNumber} cannot be decoded`, options);
  }
}

const name = (value: string) => PDFName.of(value);
const HIDDEN = 2;
const NO_VIEW = 32;

function numbersOf(document: PDFDocument, value: PDFObject | undefined, count: number): number[] | undefined {
  const list = resolve(document.context, value);
  if (!(list instanceof PDFArray) || list.size() !== count) return undefined;
  const numbers = list.asArray().map((item) => resolve(document.context, item));
  return numbers.every((item) => item instanceof PDFNumber) ? numbers.map((item) => (item as PDFNumber).asNumber()) : undefined;
}

const toBox = ([x1, y1, x2, y2]: number[]): PdfBox => ({
  x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1),
});

/** Where a viewer draws an appearance: its box, transformed, fills the Rect. */
export function appearanceMatrix(document: PDFDocument, annotation: PDFDict, appearance: PDFStream): Matrix | undefined {
  const rect = numbersOf(document, annotation.get(name("Rect")), 4);
  const bbox = numbersOf(document, appearance.dict.get(name("BBox")), 4);
  if (!rect || !bbox) return undefined;
  const own = (numbersOf(document, appearance.dict.get(name("Matrix")), 6) ?? [1, 0, 0, 1, 0, 0]) as unknown as Matrix;
  const [from, to] = [transformBox(own, toBox(bbox)), toBox(rect)];
  if (from.width === 0 || from.height === 0) return undefined;
  const [scaleX, scaleY] = [to.width / from.width, to.height / from.height];
  return [scaleX, 0, 0, scaleY, to.x - from.x * scaleX, to.y - from.y * scaleY];
}

export function currentAppearance(document: PDFDocument, annotation: PDFDict): { ref: PDFRef; stream: PDFStream } | undefined {
  const { context } = document;
  const states = resolve(context, annotation.get(name("AP")));
  if (!(states instanceof PDFDict)) return undefined;
  let value = states.get(name("N"));
  const normal = resolve(context, value);
  if (normal instanceof PDFDict) {
    const state = resolve(context, annotation.get(name("AS")));
    value = state instanceof PDFName ? normal.get(state) : undefined;
  }
  const stream = resolve(context, value);
  return value instanceof PDFRef && stream instanceof PDFStream ? { ref: value, stream } : undefined;
}

/**
 * Adds every page of `source` to `target` as a drawing. The caller must prune
 * `target` afterwards, because the pages themselves are not used.
 */
export async function copyPagesAsForms(
  source: PDFDocument,
  target: PDFDocument,
  onPage: (current: number, total: number) => void,
): Promise<{ forms: PageForm[]; losses: FormLosses }> {
  const { context } = target;
  const losses: FormLosses = { links: false, fields: false, undrawnFields: false, notes: false };
  // Then stored appearances may lack the current value, and viewers redraw them.
  const form = resolve(source.context, source.catalog.get(name("AcroForm")));
  const needsDrawing = form instanceof PDFDict && resolve(source.context, form.get(name("NeedAppearances"))) === PDFBool.True;
  const { pages } = await copySelectedPages(source, source.getPageIndices(), target);
  const forms = pages.map((page, index): PageForm => {
    const frame = frameOf(page);
    let parts: Uint8Array[];
    try {
      parts = pageContentParts(page);
    } catch (error) {
      throw new UnreadablePageError(index + 1, { cause: error });
    }
    const resources = ownResources(page);
    let xObjects = resolve(context, resources.get(name("XObject")));
    if (!(xObjects instanceof PDFDict)) {
      xObjects = context.obj({});
      resources.set(name("XObject"), xObjects);
    }
    const drawings: string[] = [];
    const annotations = resolve(context, page.node.get(name("Annots")));
    for (const item of annotations instanceof PDFArray ? annotations.asArray() : []) {
      const annotation = resolve(context, item);
      if (!(annotation instanceof PDFDict)) continue;
      const kind = resolve(context, annotation.get(name("Subtype")));
      const appearance = currentAppearance(target, annotation);
      if (kind === name("Link")) losses.links = true;
      else if (kind === name("Widget")) losses.fields = true;
      else if (kind !== name("Popup")) losses.notes = true;
      if (kind === name("Widget") && (needsDrawing || !annotation.has(name("AP")))) losses.undrawnFields = true;
      const flags = resolve(context, annotation.get(name("F")));
      const isHidden = flags instanceof PDFNumber && (flags.asNumber() & (HIDDEN | NO_VIEW)) !== 0;
      if (!appearance || isHidden || kind === name("Popup")) continue;
      const matrix = appearanceMatrix(target, annotation, appearance.stream);
      if (!matrix) continue;
      // Some writers leave these out, since the place implies them.
      appearance.stream.dict.set(name("Type"), name("XObject"));
      appearance.stream.dict.set(name("Subtype"), name("Form"));
      const key = (xObjects as PDFDict).uniqueKey("Annot");
      (xObjects as PDFDict).set(key, appearance.ref);
      drawings.push(`q ${matrixOperator(matrix)} ${key.toString()} Do Q`);
    }

    const { missingSaves, missingRestores } = stateBalance(parts);
    const encode = (text: string) => new TextEncoder().encode(text);
    const { box } = frame;
    const group = page.node.get(name("Group"));
    const ref = createForm(
      context,
      [encode(`q ${"q ".repeat(missingSaves)}`), ...parts, encode(`${"Q ".repeat(missingRestores)}Q\n${drawings.join("\n")}`)],
      resources,
      [box.x, box.y, box.x + box.width, box.y + box.height],
      { Matrix: context.obj([...invert(frame.toPdf)]), ...(group ? { Group: group } : {}) },
    );
    context.delete(page.ref);
    onPage(index + 1, pages.length);
    return { ref, width: frame.width, height: frame.height };
  });
  return { forms, losses };
}

/** Inverse of a matrix that only turns and moves. */
function invert([a, b, c, d, e, f]: Matrix): Matrix {
  const turned: Matrix = [a, c, b, d, 0, 0];
  const origin = applyMatrix(turned, -e, -f);
  return combineMatrices(turned, [1, 0, 0, 1, origin.x, origin.y]);
}
