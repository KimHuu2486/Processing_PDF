import { describe, expect, it } from "vitest";

import { sanitizeFileName, suffixedFileName } from "./naming";
import { validatePageRange } from "./validation";

describe("validatePageRange", () => {
  it("keeps a valid one-based inclusive range", () => {
    expect(validatePageRange({ start: 2, end: 5 }, 8)).toEqual({ start: 2, end: 5 });
  });

  it.each([
    [{ start: 0, end: 2 }, "core.error.page-range"],
    [{ start: 3, end: 2 }, "core.error.page-range"],
    [{ start: 1, end: 5 }, "core.error.page-range"],
    [{ start: 1.5, end: 2 }, "core.error.range-start-integer"],
    [{ start: 1, end: Number.NaN }, "core.error.range-end-integer"],
  ])("rejects invalid range %o", (range, key) => {
    expect(() => validatePageRange(range, 4)).toThrow(
      expect.objectContaining({ info: expect.objectContaining({ message: expect.objectContaining({ key }) }) }),
    );
  });
});

describe("output naming", () => {
  it("adds a suffix to the original name", () => {
    expect(suffixedFileName("Bao cao.thang 7.pdf", "_pages_3-8")).toBe("Bao cao.thang 7_pages_3-8.pdf");
    expect(suffixedFileName("anh.png", "_page_1", ".jpg")).toBe("anh_page_1.jpg");
  });

  it("removes unsafe path characters and always appends one extension", () => {
    expect(sanitizeFileName("  bao:cao/nam?.PDF  ", "a.pdf")).toBe("bao-cao-nam-.pdf");
    expect(sanitizeFileName("trang.zip", "a.zip", ".zip")).toBe("trang.zip");
  });

  it("does not allow reserved Windows file names", () => {
    expect(sanitizeFileName("CON.pdf", "ket-qua.pdf")).toBe("ket-qua.pdf");
  });
});
