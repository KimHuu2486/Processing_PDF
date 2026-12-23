import { PDFArray, PDFDict, type PDFDocument, PDFName, PDFNumber, type PDFObject, type PDFPage, PDFStream } from "@cantoo/pdf-lib";

import { join, visitOperators } from "./contentStream";
import { resolve } from "./pageResources";
import { decodeStream, nameText, readNumber } from "./streams";

type Matrix = readonly [number, number, number, number, number, number];

export interface DisplaySize {
  /** Points along the image's own axes. Infinite if a use could not be measured. */
  readonly width: number;
  readonly height: number;
}

const name = (value: string) => PDFName.of(value);
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const MAX_DEPTH = 12;

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

function asMatrix(values: readonly (number | undefined)[]): Matrix | undefined {
  return values.length === 6 && values.every((value) => value !== undefined && Number.isFinite(value))
    ? (values as unknown as Matrix)
    : undefined;
}

/**
 * The largest size at which each image is shown, over all pages. Only pages and
 * the forms they draw are measured; images used anywhere else, such as in
 * patterns or annotations, or in content that cannot be read, count as infinite.
 */
export function measureImages(document: PDFDocument, objects: Iterable<PDFObject>): Map<PDFStream, DisplaySize> {
  const { context } = document;
  const sizes = new Map<PDFStream, DisplaySize>();
  const measured = new Set<PDFObject>();
  const dictOf = (value: PDFObject | undefined) => {
    const object = resolve(context, value);
    return object instanceof PDFDict ? object : undefined;
  };
  const isImage = (stream: PDFStream) => nameText(resolve(context, stream.dict.get(name("Subtype")))) === "Image";
  const record = (image: PDFStream, width: number, height: number) => {
    const known = sizes.get(image);
    sizes.set(image, {
      width: Math.max(width, known?.width ?? 0),
      height: Math.max(height, known?.height ?? 0),
    });
  };

  function markUnknown(resources: PDFDict | undefined, seen = new Set<PDFObject>()): void {
    for (const value of dictOf(resources?.get(name("XObject")))?.values() ?? []) {
      const object = resolve(context, value);
      if (!(object instanceof PDFStream) || seen.has(object)) continue;
      seen.add(object);
      if (isImage(object)) record(object, Infinity, Infinity);
      else markUnknown(dictOf(object.dict.get(name("Resources"))), seen);
    }
  }

  function walk(
    streams: readonly PDFStream[],
    resources: PDFDict | undefined,
    start: Matrix,
    ancestors: readonly PDFObject[],
  ): void {
    const xObjects = dictOf(resources?.get(name("XObject")));
    let matrix = start;
    const saved: Matrix[] = [];
    try {
      visitOperators(join(streams.map((stream) => decodeStream(context, stream).bytes), [10]), (operator, operands) => {
        if (operator === "q") saved.push(matrix);
        else if (operator === "Q") matrix = saved.pop() ?? matrix;
        else if (operator === "cm") {
          const change = asMatrix(operands.slice(-6).map((item) => (item.kind === "number" ? item.value : undefined)));
          if (!change) throw new Error("Invalid matrix");
          matrix = multiply(change, matrix);
        } else if (operator === "Do") {
          const operand = operands.at(-1);
          const key = operand?.kind === "name" ? operand.value : "";
          const entry = xObjects?.keys().find((candidate) => nameText(candidate) === key);
          const object = entry && resolve(context, xObjects?.get(entry));
          if (!(object instanceof PDFStream)) return;
          if (isImage(object)) {
            record(object, Math.hypot(matrix[0], matrix[1]), Math.hypot(matrix[2], matrix[3]));
            return;
          }
          if (ancestors.includes(object)) return;
          if (ancestors.length > MAX_DEPTH) throw new Error("Forms nested too deeply");
          measured.add(object);
          const own = resolve(context, object.dict.get(name("Matrix")));
          const change = own instanceof PDFArray
            ? asMatrix(own.asArray().map((item) => {
                const number = resolve(context, item);
                return number instanceof PDFNumber ? number.asNumber() : undefined;
              }))
            : IDENTITY;
          walk(
            [object],
            dictOf(object.dict.get(name("Resources"))) ?? resources,
            multiply(change ?? IDENTITY, matrix),
            [...ancestors, object],
          );
        }
      });
    } catch {
      markUnknown(resources);
    }
  }

  function walkPage({ node }: PDFPage): void {
    measured.add(node);
    const contents = resolve(context, node.get(name("Contents")));
    const parts = contents instanceof PDFArray ? contents.asArray().map((item) => resolve(context, item)) : [contents];
    const unit = readNumber(context, node, "UserUnit") ?? 1;
    walk(parts.filter((part) => part instanceof PDFStream), node.Resources(), [unit, 0, 0, unit, 0, 0], [node]);
  }

  document.getPages().forEach(walkPage);
  for (const object of objects) {
    if (measured.has(object)) continue;
    const dict = object instanceof PDFStream ? object.dict : object;
    if (dict instanceof PDFDict) markUnknown(dictOf(dict.get(name("Resources"))));
  }
  return sizes;
}
