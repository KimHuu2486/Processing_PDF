import {
  PDFArray,
  PDFDict,
  type PDFDocument,
  PDFName,
  PDFNumber,
  type PDFObject,
  type PDFPage,
  PDFRef,
  PDFStream,
  PDFString,
} from "@cantoo/pdf-lib";

import { decodeText } from "./bookmarks";
import type { PdfBox } from "./geometry";
import { matrixOperator, ownResources, wrapContent } from "./pageContent";
import { applyMatrix, combineMatrices, frameOf, frameOfBox, type Matrix, transformBox } from "./pageFrame";
import { resolve } from "./pageResources";

/** Moves and scales everything on a page by the same amount in both directions. */
export interface Refit {
  /** The new page as displayed. */
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  /** New position of the old lower left corner, as displayed. */
  readonly left: number;
  readonly bottom: number;
}

const name = (value: string) => PDFName.of(value);
/** Entries of annotations that hold x and y in turn. */
const POINT_LISTS = ["Rect", "QuadPoints", "Vertices", "L", "CL"].map(name);
/** Entries that hold lengths. */
const LENGTH_LISTS = ["RD"].map(name);
const INNER_BOXES = ["BleedBox", "TrimBox", "ArtBox"].map(name);

function mapNumbers(document: PDFDocument, value: PDFObject | undefined, map: (value: number, index: number) => number) {
  const { context } = document;
  const list = resolve(context, value);
  if (!(list instanceof PDFArray)) return undefined;
  const numbers = list.asArray().map((item) => resolve(context, item));
  if (!numbers.every((item) => item instanceof PDFNumber)) return undefined;
  return context.obj(numbers.map((item, index) => map((item as PDFNumber).asNumber(), index)));
}

function transformAnnotations(page: PDFPage, matrix: Matrix, done: Set<PDFObject>): void {
  const { doc } = page;
  const { context } = doc;
  const [scale, , , , moveX, moveY] = matrix;
  const point = (value: number, index: number) => scale * value + (index % 2 ? moveY : moveX);
  const annotations = resolve(context, page.node.get(name("Annots")));
  for (const item of annotations instanceof PDFArray ? annotations.asArray() : []) {
    const annotation = resolve(context, item);
    if (!(annotation instanceof PDFDict) || done.has(annotation)) continue;
    done.add(annotation);
    for (const key of POINT_LISTS) {
      const points = mapNumbers(doc, annotation.get(key), point);
      if (points) annotation.set(key, points);
    }
    for (const key of LENGTH_LISTS) {
      const lengths = mapNumbers(doc, annotation.get(key), (value) => scale * value);
      if (lengths) annotation.set(key, lengths);
    }
    const strokes = resolve(context, annotation.get(name("InkList")));
    if (strokes instanceof PDFArray) {
      annotation.set(name("InkList"), context.obj(strokes.asArray().map((stroke) => mapNumbers(doc, stroke, point) ?? stroke)));
    }
    // Viewers rebuild fields with this font size once their value changes.
    const appearance = decodeText(resolve(context, annotation.get(name("DA"))));
    if (appearance !== undefined && scale !== 1) {
      const scaled = appearance.replace(/([\d.]+)(\s+Tf)/, (_, size: string, end: string) =>
        `${Number((Number(size) * scale).toFixed(3))}${end}`);
      annotation.set(name("DA"), PDFString.of(scaled));
    }
  }
}

/** Patterns ignore the scale of the content they are used in. */
function transformPatterns(page: PDFPage, matrix: Matrix): void {
  const { context } = page.doc;
  const patterns = resolve(context, ownResources(page).get(name("Pattern")));
  if (!(patterns instanceof PDFDict)) return;
  for (const [key, value] of patterns.entries()) {
    const pattern = resolve(context, value);
    const isStream = pattern instanceof PDFStream;
    if (!isStream && !(pattern instanceof PDFDict)) continue;
    const copy = pattern.clone(context);
    const dict = copy instanceof PDFStream ? copy.dict : copy;
    const own = resolve(context, dict.get(name("Matrix")));
    const numbers = own instanceof PDFArray ? own.asArray().map((item) => resolve(context, item)) : [];
    const current = numbers.length === 6 && numbers.every((item) => item instanceof PDFNumber)
      ? (numbers.map((item) => (item as PDFNumber).asNumber()) as unknown as Matrix)
      : ([1, 0, 0, 1, 0, 0] as const);
    dict.set(name("Matrix"), context.obj([...combineMatrices(current, matrix)]));
    patterns.set(key, context.register(copy));
  }
}

const boxArray = ({ x, y, width, height }: PdfBox) => [x, y, x + width, y + height];

/**
 * Changes pages in place, so that links, form fields, notes, bookmarks and
 * attachments stay. Content outside the old visible area stays hidden.
 */
export function refitPages(document: PDFDocument, refits: ReadonlyMap<number, Refit>, onPage: () => void): void {
  const { context } = document;
  const matrices = new Map<PDFObject, Matrix>();
  const annotations = new Set<PDFObject>();
  for (const [index, { width, height, scale, left, bottom }] of refits) {
    const page = document.getPage(index);
    const frame = frameOf(page);
    const sideways = frame.rotation % 180 !== 0;
    const box = { x: 0, y: 0, width: sideways ? height : width, height: sideways ? width : height };
    // The lower left corner of the old page as displayed must land here.
    const origin = applyMatrix(frameOfBox(box, frame.rotation).toPdf, left, bottom);
    const matrix: Matrix = [
      scale, 0, 0, scale,
      origin.x - scale * frame.toPdf[4],
      origin.y - scale * frame.toPdf[5],
    ];
    matrices.set(page.node, matrix);

    const clip = [frame.box.x, frame.box.y, frame.box.width, frame.box.height].map((value) => Number(value.toFixed(4)));
    wrapContent(page, `${matrixOperator(matrix)} ${clip.join(" ")} re W n`);
    transformPatterns(page, matrix);
    transformAnnotations(page, matrix, annotations);
    for (const key of INNER_BOXES) {
      const inner = resolve(context, page.node.get(key));
      if (!(inner instanceof PDFArray)) continue;
      try {
        page.node.set(key, context.obj(boxArray(transformBox(matrix, inner.asRectangle()))));
      } catch {
        page.node.delete(key);
      }
    }
    page.setMediaBox(box.x, box.y, box.width, box.height);
    page.setCropBox(box.x, box.y, box.width, box.height);
    onPage();
  }
  transformDestinations(document, matrices);
}

/** Adjusts every jump to a position on a changed page, wherever it is stored. */
function transformDestinations(document: PDFDocument, matrices: ReadonlyMap<PDFObject, Matrix>): void {
  const { context } = document;
  const seen = new Set<PDFObject>();
  const pending = context.enumerateIndirectObjects().map(([, object]) => object);
  while (pending.length > 0) {
    const object = pending.pop();
    if (!object || seen.has(object)) continue;
    if (object instanceof PDFArray) {
      seen.add(object);
      transformDestination(document, object, matrices);
      for (const item of object.asArray()) if (item instanceof PDFArray || item instanceof PDFDict) pending.push(item);
    } else if (object instanceof PDFDict || object instanceof PDFStream) {
      seen.add(object);
      const dict = object instanceof PDFStream ? object.dict : object;
      for (const item of dict.values()) if (item instanceof PDFArray || item instanceof PDFDict) pending.push(item);
    }
  }
}

function transformDestination({ context }: PDFDocument, destination: PDFArray, matrices: ReadonlyMap<PDFObject, Matrix>): void {
  if (destination.size() < 3) return;
  const [target, view] = [destination.get(0), destination.get(1)];
  if (!(target instanceof PDFRef) || !(view instanceof PDFName)) return;
  const page = context.lookup(target);
  const matrix = page && matrices.get(page);
  if (!matrix) return;
  const [scale, , , , moveX, moveY] = matrix;
  const axes = { XYZ: "xy", FitH: "y", FitBH: "y", FitV: "x", FitBV: "x", FitR: "xyxy" }[view.decodeText()] ?? "";
  [...axes].forEach((axis, index) => {
    if (index + 2 >= destination.size()) return;
    const value = resolve(context, destination.get(index + 2));
    if (value instanceof PDFNumber) {
      destination.set(index + 2, PDFNumber.of(scale * value.asNumber() + (axis === "x" ? moveX : moveY)));
    }
  });
}
