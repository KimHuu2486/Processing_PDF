import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, describe, expect, it, vi } from "vitest";

import { pageRules, preparePrint } from "./printPages";

describe("pageRules", () => {
  it("prints each page in its own size and orientation", () => {
    const { css, names } = pageRules([
      { width: 595.28, height: 841.89 },
      { width: 841.89, height: 595.28 },
      { width: 595.28, height: 841.89 },
    ]);
    expect(names).toEqual(["size-0", "size-1", "size-0"]);
    expect(css).toContain("@page size-0 { size: 595.28pt 841.89pt; margin: 0 }");
    expect(css).toContain("@page size-1 { size: 841.89pt 595.28pt; margin: 0 }");
  });

  it("gives one size to the whole print when all pages are equal", () => {
    expect(pageRules([{ width: 100, height: 200 }]).css).toContain("@page { size: 100pt 200pt; margin: 0 }");
  });
});

describe("preparePrint", () => {
  afterEach(() => vi.restoreAllMocks());

  const fakeDocument = (count: number) =>
    ({
      numPages: count,
      getPage: async () => ({
        cleanup: () => undefined,
        getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 200 * scale }),
        render: () => ({ promise: Promise.resolve(), cancel: () => undefined }),
      }),
    }) as unknown as PDFDocumentProxy;

  it("puts every page on the print sheet, and takes the sheet away afterwards", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(new Blob(["x"])));
    // jsdom loads no images.
    vi.spyOn(HTMLImageElement.prototype, "src", "set").mockImplementation(function (this: HTMLImageElement) {
      queueMicrotask(() => this.dispatchEvent(new Event("load")));
    });
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const progress = vi.fn();
    const sheet = await preparePrint(fakeDocument(3), progress, new AbortController().signal);
    expect(progress.mock.calls).toEqual([[1], [2], [3]]);
    expect(document.querySelectorAll(".viewer-print img")).toHaveLength(3);
    expect(document.body).toHaveClass("is-printing-pages");
    sheet.remove();
    expect(document.querySelector(".viewer-print")).toBeNull();
    expect(document.body).not.toHaveClass("is-printing-pages");
    expect(revoke).toHaveBeenCalledTimes(3);
  });

  it("leaves nothing behind when it is cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(preparePrint(fakeDocument(2), () => undefined, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(document.querySelector(".viewer-print")).toBeNull();
    expect(document.body).not.toHaveClass("is-printing-pages");
  });
});
