import { PDFArray, PDFDict, PDFName, PDFNumber, type PDFObject, type PDFPage, PDFStream } from "@cantoo/pdf-lib";

import { join, type Operand, visitOperators } from "./contentStream";
import type { PdfBox } from "./geometry";
import { combineMatrices, type Matrix, transformBox, visibleBox } from "./pageFrame";
import { resolve } from "./pageResources";
import { decodeStream, nameText } from "./streams";

export interface DrawnObject {
  /** Where it lies on the page, in PDF coordinates. Undefined if that is unknown. */
  readonly boxes: (PdfBox | undefined)[];
  /** True if the page may show only a part of it. */
  isPartlyHidden: boolean;
}

export interface PageDrawing {
  readonly contents: ReadonlySet<PDFStream>;
  /** Images and nested drawings. */
  readonly objects: ReadonlyMap<PDFStream, DrawnObject>;
}

const name = (value: string) => PDFName.of(value);
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const MAX_DEPTH = 16;
const MAX_DRAWN = 20_000;
/** Finer than anyone can see. */
const MAX_PIXELS_PER_POINT = 25;
/** Images are often placed a little beyond the page on purpose. */
const TOLERANCE = 1;

function intersect(a: PdfBox, b: PdfBox): PdfBox {
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
  return {
    x, y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  };
}

const isInside = (inner: PdfBox, outer: PdfBox) =>
  inner.x >= outer.x - TOLERANCE && inner.y >= outer.y - TOLERANCE &&
  inner.x + inner.width <= outer.x + outer.width + TOLERANCE && inner.y + inner.height <= outer.y + outer.height + TOLERANCE;

interface State {
  readonly matrix: Matrix;
  /** Undefined once content was clipped to a shape that is not a box. */
  readonly clip: PdfBox | undefined;
  /** True if content is drawn see-through or through a mask. */
  readonly isFaint: boolean;
}

/** The smallest box around both. */
function around(a: PdfBox | undefined, b: PdfBox): PdfBox {
  if (!a) return b;
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

/**
 * Finds the images and nested drawings of a page and where they lie. Whatever
 * cannot be followed, such as patterns, counts as lying anywhere and hidden.
 */
export function drawnObjects(page: PDFPage): PageDrawing {
  const { context } = page.doc;
  const objects = new Map<PDFStream, DrawnObject>();
  const record = (stream: PDFStream, box: PdfBox | undefined, hidden: boolean) => {
    const entry = objects.get(stream) ?? { boxes: [], isPartlyHidden: false };
    entry.boxes.push(box);
    entry.isPartlyHidden ||= hidden;
    objects.set(stream, entry);
  };
  const dictOf = (value: PDFObject | undefined) => {
    const object = resolve(context, value);
    return object instanceof PDFDict ? object : undefined;
  };

  /** Everything below a resource dictionary, at an unknown place. */
  const recordAll = (root: PDFObject | undefined) => {
    const pending = [root];
    const seen = new Set<PDFObject>();
    while (pending.length > 0) {
      const object = resolve(context, pending.pop());
      if (!object || seen.has(object)) continue;
      seen.add(object);
      if (object instanceof PDFStream) {
        const kind = nameText(resolve(context, object.dict.get(name("Subtype"))));
        if (kind === "Image" || kind === "Form") record(object, undefined, true);
        pending.push(object.dict);
      } else if (object instanceof PDFArray) pending.push(...object.asArray());
      else if (object instanceof PDFDict) {
        for (const [key, value] of object.entries()) if (key !== name("Parent") && key !== name("P")) pending.push(value);
      }
    }
  };

  const numberOf = (value: PDFObject | undefined) => {
    const number = resolve(context, value);
    return number instanceof PDFNumber ? number.asNumber() : undefined;
  };
  const numbers = (value: PDFObject | undefined, count: number): number[] | undefined => {
    const list = resolve(context, value);
    if (!(list instanceof PDFArray) || list.size() !== count) return undefined;
    const items = list.asArray().map((item) => resolve(context, item));
    return items.every((item) => item instanceof PDFNumber) ? items.map((item) => (item as PDFNumber).asNumber()) : undefined;
  };

  let drawn = 0;
  const images: { entry: DrawnObject; box: PdfBox }[] = [];
  /** What is painted now can hide the images below it. */
  const coverImages = (box: PdfBox) => {
    for (const image of images) if (boxesOverlap(image.box, box)) image.entry.isPartlyHidden = true;
  };
  const isFaint = (stateDict: PDFDict, before: boolean): boolean => {
    let faint = before;
    for (const key of ["ca", "CA"]) {
      const alpha = resolve(context, stateDict.get(name(key)));
      if (alpha instanceof PDFNumber) faint = alpha.asNumber() < 1;
    }
    const mode = nameText(resolve(context, stateDict.get(name("BM"))));
    return faint || (mode !== undefined && mode !== "Normal" && mode !== "Compatible") || dictOf(stateDict.get(name("SMask"))) !== undefined;
  };
  const follow = (bytes: Uint8Array, resources: PDFDict | undefined, start: State, active: readonly PDFStream[]): void => {
    let state = start;
    const saved: State[] = [];
    let path: PdfBox | "other" | undefined;
    let clips = false;
    /** Around everything the path touches. */
    let bounds: PdfBox | undefined;
    const reach = (coordinates: readonly number[]) => {
      for (let index = 0; index + 1 < coordinates.length; index += 2) {
        bounds = around(bounds, transformBox(state.matrix, { x: coordinates[index], y: coordinates[index + 1], width: 0, height: 0 }));
      }
    };
    const values = (operands: readonly Operand[], count: number) => {
      const list = operands.slice(-count).map((operand) => (operand.kind === "number" ? operand.value : NaN));
      if (list.length !== count || list.some(Number.isNaN)) throw new Error("Unexpected operands");
      return list;
    };
    visitOperators(bytes, (operator, operands) => {
      switch (operator) {
        case "q":
          saved.push(state);
          break;
        case "Q":
          state = saved.pop() ?? state;
          break;
        case "cm":
          state = { ...state, matrix: combineMatrices(values(operands, 6) as unknown as Matrix, state.matrix) };
          break;
        case "re": {
          const [x, y, width, height] = values(operands, 4);
          const isUpright = (state.matrix[1] === 0 && state.matrix[2] === 0) || (state.matrix[0] === 0 && state.matrix[3] === 0);
          const box = { x: Math.min(x, x + width), y: Math.min(y, y + height), width: Math.abs(width), height: Math.abs(height) };
          path = path || !isUpright ? "other" : transformBox(state.matrix, box);
          bounds = around(bounds, transformBox(state.matrix, box));
          break;
        }
        case "m": case "l": case "c": case "v": case "y":
          path = "other";
          reach(values(operands, operator === "c" ? 6 : operator === "m" || operator === "l" ? 2 : 4));
          break;
        case "gs": {
          const operand = operands.at(-1);
          const list = dictOf(resources?.get(name("ExtGState")));
          const key = operand?.kind === "name" ? list?.keys().find((item) => nameText(item) === operand.value) : undefined;
          const chosen = dictOf(key && list?.get(key));
          if (chosen) state = { ...state, isFaint: isFaint(chosen, state.isFaint) };
          break;
        }
        case "sh":
          if (state.clip) coverImages(state.clip);
          else images.forEach(({ entry }) => (entry.isPartlyHidden = true));
          break;
        case "W": case "W*":
          clips = true;
          break;
        case "n": case "f": case "F": case "f*": case "S": case "s": case "B": case "B*": case "b": case "b*":
          if (clips && path) state = { ...state, clip: path === "other" || !state.clip ? undefined : intersect(state.clip, path) };
          if (bounds && !["n", "S", "s"].includes(operator)) coverImages(state.clip ? intersect(state.clip, bounds) : bounds);
          path = undefined;
          bounds = undefined;
          clips = false;
          break;
        case "Do": {
          const operand = operands.at(-1);
          const list = dictOf(resources?.get(name("XObject")));
          const key = operand?.kind === "name" ? list?.keys().find((item) => nameText(item) === operand.value) : undefined;
          const stream = resolve(context, key && list?.get(key));
          if (!(stream instanceof PDFStream)) break;
          if ((drawn += 1) > MAX_DRAWN) throw new Error("Too many drawings");
          const isForm = nameText(resolve(context, stream.dict.get(name("Subtype")))) === "Form";
          let box: PdfBox = { x: 0, y: 0, width: 1, height: 1 };
          let { matrix } = state;
          if (isForm) {
            const [x1, y1, x2, y2] = numbers(stream.dict.get(name("BBox")), 4) ?? [];
            if (y2 === undefined) throw new Error("Drawing without a box");
            box = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
            matrix = combineMatrices((numbers(stream.dict.get(name("Matrix")), 6) ?? IDENTITY) as unknown as Matrix, matrix);
          }
          const placed = transformBox(matrix, box);
          let hidden = !state.clip || !isInside(placed, state.clip) || state.isFaint;
          if (!isForm) {
            const pixels = (numberOf(stream.dict.get(name("Width"))) ?? 0) * (numberOf(stream.dict.get(name("Height"))) ?? 0);
            hidden ||= pixels > placed.width * placed.height * MAX_PIXELS_PER_POINT ** 2;
            coverImages(placed);
          }
          record(stream, placed, hidden);
          const entry = objects.get(stream);
          if (!isForm && entry) images.push({ entry, box: placed });
          if (!isForm || active.includes(stream)) break;
          if (active.length >= MAX_DEPTH) throw new Error("Drawings nested too deeply");
          follow(
            decodeStream(context, stream).bytes,
            dictOf(stream.dict.get(name("Resources"))) ?? resources,
            { matrix, clip: state.clip && intersect(state.clip, placed), isFaint: state.isFaint },
            [...active, stream],
          );
        }
      }
    });
  };

  const resources = dictOf(page.node.getInheritableAttribute(name("Resources")));
  const listed = resolve(context, page.node.get(name("Contents")));
  const contents = (listed instanceof PDFArray ? listed.asArray().map((item) => resolve(context, item)) : [listed]).filter(
    (item): item is PDFStream => item instanceof PDFStream,
  );
  try {
    const bytes = join(contents.map((stream) => decodeStream(context, stream).bytes), [10]);
    follow(bytes, resources, { matrix: IDENTITY, clip: visibleBox(page), isFaint: false }, []);
  } catch {
    recordAll(resources);
  }
  recordAll(resources?.get(name("Pattern")));
  recordAll(resources?.get(name("ExtGState")));
  recordAll(page.node.get(name("Annots")));
  return { contents: new Set(contents), objects };
}

export const boxesOverlap = (a: PdfBox, b: PdfBox): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

