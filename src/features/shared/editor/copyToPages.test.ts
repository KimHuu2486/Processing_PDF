import type { PDFDocumentProxy } from "pdfjs-dist";
import { describe, expect, it } from "vitest";

import { copyToPages } from "./copyToPages";

describe("copyToPages", () => {
  it("puts a copy at the same place of every other page, inside its edges", async () => {
    const sizes = [[600, 800], [600, 800], [300, 200]];
    const document = {
      numPages: 3,
      getPage: async (page: number) => ({ getViewport: () => ({ width: sizes[page - 1][0], height: sizes[page - 1][1] }) }),
    } as unknown as PDFDocumentProxy;
    const box = { x: 100, y: 700, width: 200, height: 50 };
    const copies = await copyToPages(document, { id: "a", pageIndex: 0, box, note: "kept" });
    expect(copies).toEqual([
      { id: expect.any(String), pageIndex: 1, box, note: "kept" },
      { id: expect.any(String), pageIndex: 2, box: { x: 100, y: 150, width: 200, height: 50 }, note: "kept" },
    ]);
    expect(new Set(["a", ...copies.map(({ id }) => id)]).size).toBe(3);
  });

  it("leaves out pages that have the same place taken", async () => {
    const document = { numPages: 3, getPage: async () => ({ getViewport: () => ({ width: 600, height: 800 }) }) } as unknown as PDFDocumentProxy;
    const box = { x: 100, y: 700, width: 200, height: 50 };
    const copies = await copyToPages(document, { id: "a", pageIndex: 0, box }, [
      { id: "b", pageIndex: 1, box },
      { id: "c", pageIndex: 2, box: { ...box, x: 300 } },
    ]);
    expect(copies.map(({ pageIndex }) => pageIndex)).toEqual([2]);
  });
});
