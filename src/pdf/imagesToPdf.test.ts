import { describe, expect, it } from "vitest";

import { makePng } from "../../e2e/fixtures";
import { openOutput, runOperation } from "../test/operation";
import imagesToPdf from "../features/images-to-pdf/images-to-pdf.op";
import scanToPdf from "../features/scan-to-pdf/scan-to-pdf.op";
import type { ExifOrientation, ImageInput } from "./types";

function arrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function concatenateBytes(...parts: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(
    parts.reduce((total, part) => total + part.byteLength, 0),
  );
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}

function jpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.byteLength + 2;
  return concatenateBytes(
    new Uint8Array([
      0xff,
      marker,
      (length >>> 8) & 0xff,
      length & 0xff,
    ]),
    payload,
  );
}

function jpegExifOrientationPayload(orientation: number): Uint8Array {
  return new Uint8Array([
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00,
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00,
    orientation, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  ]);
}

function includesBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  return haystack.some((_, start) =>
    needle.every((byte, index) => haystack[start + index] === byte),
  );
}

function makeJpegWithPrivateMetadata(): ArrayBuffer {
  const base64 = [
    "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQE",
    "BQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/",
    "2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQU",
    "FBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAIDASIAAhEBAxEB/8QA",
    "HwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUF",
    "BAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkK",
    "FhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1",
    "dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXG",
    "x8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEB",
    "AQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAEC",
    "AxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRom",
    "JygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOE",
    "hYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU",
    "1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD4H8Q/8h/U",
    "v+vmX/0M0UUV/ptkP/Ipwn/XuH/pKPAzr/kZ4r/r5P8A9KZ//9k=",
  ].join("");
  const jpeg = Uint8Array.from(atob(base64), (character) =>
    character.charCodeAt(0),
  );
  const xmp = new TextEncoder().encode(
    "http://ns.adobe.com/xap/1.0/\0private-xmp",
  );
  const comment = new TextEncoder().encode("private-comment");
  return arrayBuffer(
    concatenateBytes(
      jpeg.subarray(0, 2),
      jpegSegment(0xe1, jpegExifOrientationPayload(6)),
      jpegSegment(0xe1, xmp),
      jpegSegment(0xfe, comment),
      jpeg.subarray(2),
    ),
  );
}

const png = (name: string, width: number, height: number): ImageInput => ({
  id: name,
  name,
  mimeType: "image/png",
  blob: new Blob([new Uint8Array(makePng(width, height))], { type: "image/png" }),
  rotation: 0,
});
const outputName = "images.pdf";

describe.each([
  ["images-to-pdf", imagesToPdf],
  ["scan-to-pdf", scanToPdf],
])("%s operation", (_id, operation) => {
  it("creates one A4 page per image and chooses its orientation", async () => {
    const { output, progress } = await runOperation(operation, {
      images: [png("landscape.png", 4, 2), png("portrait.png", 2, 4)],
      outputName,
    });
    const pdf = await openOutput(output);
    expect(pdf.getPages().map((page) => page.getSize())).toEqual([
      { width: 841.89, height: 595.28 },
      { width: 595.28, height: 841.89 },
    ]);
    expect(progress.at(-1)).toEqual({ phase: "saving", fraction: null });
  });

  it("uses the EXIF orientation but omits JPEG metadata from the PDF", async () => {
    const { output } = await runOperation(operation, {
      images: [{
        id: "photo",
        name: "photo.jpg",
        mimeType: "image/jpeg",
        blob: new Blob([makeJpegWithPrivateMetadata()], { type: "image/jpeg" }),
        rotation: 0,
      }],
      outputName,
    });
    const bytes = new Uint8Array(await output.files[0].blob.arrayBuffer());
    const text = (value: string) => new TextEncoder().encode(value);
    expect((await openOutput(output)).getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 });
    expect(includesBytes(bytes, text("JFIF"))).toBe(true);
    expect(includesBytes(bytes, text("Exif\0\0"))).toBe(false);
    expect(includesBytes(bytes, text("private-xmp"))).toBe(false);
    expect(includesBytes(bytes, text("private-comment"))).toBe(false);
  });

  it("names an image that cannot be embedded", async () => {
    const broken = { ...png("hong.png", 2, 2), blob: new Blob(["not a PNG"]) };
    await expect(runOperation(operation, { images: [broken], outputName })).rejects.toMatchObject({
      code: "unsupported-file",
      info: { file: "hong.png" },
    });
  });

  it("rejects an empty list and an invalid orientation", async () => {
    await expect(runOperation(operation, { images: [], outputName })).rejects.toMatchObject({ code: "invalid-input" });
    const image = { ...png("a.png", 2, 2), exifOrientation: 9 as ExifOrientation };
    await expect(runOperation(operation, { images: [image], outputName })).rejects.toMatchObject({ code: "unsupported-file" });
  });
});
