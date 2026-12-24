import {
  decodePDFRawStream,
  PDFArray,
  type PDFContext,
  PDFDict,
  PDFFlateStream,
  PDFName,
  PDFNumber,
  type PDFObject,
  PDFRawStream,
  PDFStream,
} from "@cantoo/pdf-lib";

import { decodeNameEscapes } from "./contentStream";
import { resolve } from "./pageResources";

/** Filters whose output is an image rather than bytes. */
const IMAGE_FILTERS = new Set(["DCTDecode", "DCT", "JPXDecode", "CCITTFaxDecode", "CCF", "JBIG2Decode"]);

export interface DecodedStream {
  readonly bytes: Uint8Array;
  /** The image filter that is left, if any. */
  readonly imageFilter?: string;
  readonly imageParameters?: PDFDict;
}

export function nameText(value: PDFObject | undefined): string | undefined {
  return value instanceof PDFName ? decodeNameEscapes(value.asString().slice(1)) : undefined;
}

export function readNumber(context: PDFContext, dict: PDFDict, key: string): number | undefined {
  const value = resolve(context, dict.get(PDFName.of(key)));
  return value instanceof PDFNumber ? value.asNumber() : undefined;
}

function items(context: PDFContext, value: PDFObject | undefined): (PDFObject | undefined)[] {
  const object = resolve(context, value);
  if (object instanceof PDFArray) return object.asArray().map((item) => resolve(context, item));
  return object ? [object] : [];
}

/** Undoes the row predictors that pdf-lib ignores. */
function undoPredictor(bytes: Uint8Array, context: PDFContext, parameters: PDFDict): Uint8Array {
  const read = (key: string, fallback: number) => readNumber(context, parameters, key) ?? fallback;
  const predictor = read("Predictor", 1);
  if (predictor <= 1) return bytes;
  const colors = read("Colors", 1);
  const bits = read("BitsPerComponent", 8);
  const stride = Math.ceil((read("Columns", 1) * colors * bits) / 8);
  const step = Math.max(1, Math.ceil((colors * bits) / 8));
  if (predictor === 2) {
    if (bits !== 8) throw new Error(`TIFF predictor with ${bits} bits`);
    const output = bytes.slice();
    for (let index = 0; index < output.length; index += 1) {
      if (index % stride >= step) output[index] += output[index - step];
    }
    return output;
  }
  const rows = Math.ceil(bytes.length / (stride + 1));
  const output = new Uint8Array(rows * stride);
  for (let row = 0; row < rows; row += 1) {
    const type = bytes[row * (stride + 1)];
    const from = row * (stride + 1) + 1;
    const to = row * stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= step ? output[to + x - step] : 0;
      const up = row > 0 ? output[to + x - stride] : 0;
      const corner = row > 0 && x >= step ? output[to + x - stride - step] : 0;
      let prediction = 0;
      if (type === 1) prediction = left;
      else if (type === 2) prediction = up;
      else if (type === 3) prediction = (left + up) >> 1;
      else if (type === 4) {
        const estimate = left + up - corner;
        const [a, b, c] = [left, up, corner].map((value) => Math.abs(estimate - value));
        prediction = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      output[to + x] = (bytes[from + x] ?? 0) + prediction;
    }
  }
  return output;
}

/** Decodes a stream up to its image filter. Throws on data it cannot decode. */
export function decodeStream(context: PDFContext, stream: PDFStream): DecodedStream {
  if (stream instanceof PDFFlateStream) return { bytes: stream.getUnencodedContents() };
  if (!(stream instanceof PDFRawStream) || stream.dict.has(PDFName.of("F"))) {
    throw new Error("Stream data is not in the file");
  }
  const filters = items(context, stream.dict.get(PDFName.of("Filter")));
  const parameters = items(context, stream.dict.get(PDFName.of("DecodeParms")));
  let bytes = stream.contents;
  for (const [index, filter] of filters.entries()) {
    const name = nameText(filter);
    const own = parameters[index];
    const dict = own instanceof PDFDict ? own : undefined;
    if (!name || name === "Crypt") throw new Error(`Unsupported filter ${name}`);
    if (IMAGE_FILTERS.has(name)) {
      if (index < filters.length - 1) throw new Error(`Filter after ${name}`);
      return { bytes, imageFilter: name, imageParameters: dict };
    }
    const single = context.obj({ Filter: name });
    if (dict) single.set(PDFName.of("DecodeParms"), dict);
    bytes = decodePDFRawStream(PDFRawStream.of(single, bytes)).decode();
    if (dict) bytes = undoPredictor(bytes, context, dict);
  }
  return { bytes };
}
