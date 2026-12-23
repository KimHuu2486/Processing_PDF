// @vitest-environment node
import { deflateSync } from "node:zlib";

import { PDFDocument, PDFRawStream } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import type { LiteralObject } from "../test/pdfObjects";
import { decodeStream } from "./streams";

const { context } = await PDFDocument.create();
const raw = (dict: LiteralObject, bytes: Uint8Array) => PDFRawStream.of(context.obj(dict), bytes);

describe("decodeStream", () => {
  // Two RGB pixels per row; the bytes after each filter type were worked out by hand.
  it("undoes every PNG row filter", () => {
    const encoded = new Uint8Array([
      0, 10, 20, 30, 40, 50, 60,
      1, 1, 2, 3, 4, 5, 6,
      2, 1, 1, 1, 1, 1, 1,
      3, 1, 1, 1, 1, 1, 1,
      4, 1, 1, 1, 1, 1, 1,
    ]);
    const parameters = { Predictor: 15, Colors: 3, Columns: 2 };
    const { bytes } = decodeStream(context, raw({ Filter: "FlateDecode", DecodeParms: parameters }, deflateSync(encoded)));
    expect([...bytes]).toEqual([
      10, 20, 30, 40, 50, 60,
      1, 2, 3, 5, 7, 9,
      2, 3, 4, 6, 8, 10,
      2, 2, 3, 5, 6, 7,
      3, 3, 4, 6, 7, 8,
    ]);
  });

  it("undoes the TIFF predictor", () => {
    const parameters = { Predictor: 2, Colors: 1, Columns: 3 };
    const { bytes } = decodeStream(context, raw({ Filter: ["FlateDecode"], DecodeParms: [parameters] }, deflateSync(new Uint8Array([5, 1, 1, 9, 0, 1]))));
    expect([...bytes]).toEqual([5, 6, 7, 9, 9, 10]);
  });

  it("stops at an image filter and returns its input", () => {
    const { bytes, imageFilter } = decodeStream(context, raw({ Filter: ["ASCIIHexDecode", "DCTDecode"] }, Buffer.from("FFD8FF>")));
    expect([...bytes]).toEqual([0xff, 0xd8, 0xff]);
    expect(imageFilter).toBe("DCTDecode");
  });

  it("refuses data that is not in the file", () => {
    expect(() => decodeStream(context, raw({ F: "outside.bin" }, new Uint8Array()))).toThrow("not in the file");
  });
});
