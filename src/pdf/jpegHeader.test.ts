// @vitest-environment node
import { describe, expect, it } from "vitest";

import { cmykJpeg, jpegWithExif } from "../../e2e/fixtures";
import { readJpegExifOrientation } from "./imageOrientation";
import { jpegHeader, withoutViewerHints } from "./jpegHeader";

describe("jpeg header", () => {
  it("reads size and components", () => {
    expect(jpegHeader(jpegWithExif())).toEqual({ width: 32, height: 16, components: 3 });
    expect(jpegHeader(cmykJpeg(24, 8))).toEqual({ width: 24, height: 8, components: 4 });
    expect(jpegHeader(new Uint8Array([0xff, 0xd8, 0xff]))).toBeUndefined();
  });

  it("removes Exif data and keeps the Adobe segment and the image data", async () => {
    const source = jpegWithExif({ orientation: 6 });
    const plain = Buffer.from(await withoutViewerHints(source).arrayBuffer());
    expect(readJpegExifOrientation(new Uint8Array(plain).buffer)).toBe(1);
    expect(plain.subarray(-20).equals(source.subarray(-20))).toBe(true);
    const cmyk = cmykJpeg();
    expect(Buffer.from(await withoutViewerHints(cmyk).arrayBuffer()).equals(cmyk)).toBe(true);
  });
});
