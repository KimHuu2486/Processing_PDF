// @vitest-environment node
import { PDFDocument } from "@cantoo/pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";

import { CJK_TEXT, makeCjkPdf, OWNER_PASSWORD_PDF } from "../../test/pdfFixtures";

// PDF.js's Node environment needs the polyfills shipped in its existing legacy build.
await import("pdfjs-dist/legacy/build/pdf.mjs");
// @ts-expect-error PDF.js does not publish declarations for its worker entry.
await import("pdfjs-dist/build/pdf.worker.mjs");
const { loadPdfDocument } = await import("./pdfDocuments");
const { readPdfMetadata } = await import("./pdfMetadata");
const { selectPdf } = await import("./pdfInput");
const { pdfJsAssetUrls } = await import("./pdfJs");

async function pdfFile(name = "valid.pdf") {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const bytes = new Uint8Array(await pdf.save());
  return new File([bytes], name, { type: "application/pdf" });
}

describe("shared PDF document lifecycle", () => {
  it("can load another document while a previous document closes", async () => {
    const first = await loadPdfDocument(await pdfFile("a.pdf"));
    const second = await loadPdfDocument(await pdfFile("b.pdf"));
    const closing = first.close();
    const third = await loadPdfDocument(await pdfFile("c.pdf"));
    await closing;
    expect((await second.document.getPage(1)).pageNumber).toBe(1);
    expect((await third.document.getPage(1)).pageNumber).toBe(1);
    await Promise.all([second.close(), third.close()]);
  });

  it("rejects aborted reads without touching the file", async () => {
    const controller = new AbortController();
    controller.abort();
    const file = await pdfFile();
    Object.defineProperty(file, "arrayBuffer", { value: () => { throw new Error("Must not read"); } });
    await expect(loadPdfDocument(file, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("settles active cancellation and frees both loading slots for later files", async () => {
    const controllers = [new AbortController(), new AbortController()];
    const reads = await Promise.all(controllers.map(async (controller) => {
      const file = await pdfFile();
      Object.defineProperty(file, "arrayBuffer", { value: () => new Promise<ArrayBuffer>(() => {}) });
      const reading = loadPdfDocument(file, controller.signal);
      const rejected = expect(reading).rejects.toMatchObject({ name: "AbortError" });
      controller.abort();
      return rejected;
    }));
    await Promise.all(reads);
    const next = await loadPdfDocument(await pdfFile());
    expect(next.document.numPages).toBe(1);
    await next.close();
  });

  it("reports an empty PDF separately from corrupt data", async () => {
    await expect(readPdfMetadata(new File([], "empty.pdf"))).rejects.toMatchObject({
      info: { message: { key: "core.input.empty-pdf-file" } },
    });
    await expect(readPdfMetadata(new File(["garbage"], "broken.pdf"))).rejects.toMatchObject({
      code: "corrupt-pdf",
      info: { message: { key: "core.input.pdf-corrupt" } },
    });
    await expect(readPdfMetadata(await pdfFile())).resolves.toEqual({ pageCount: 1, encrypted: false });
  });
});

describe("encryption at admission", () => {
  const encrypted = new File([OWNER_PASSWORD_PDF], "khoa.pdf", { type: "application/pdf" });

  it("notices a PDF that opens without a password but is encrypted", async () => {
    await expect(readPdfMetadata(encrypted)).resolves.toEqual({ pageCount: 1, encrypted: true });
  });

  it("rejects it when the file is chosen, not after the user edited it", async () => {
    await expect(selectPdf(encrypted)).rejects.toMatchObject({ code: "encrypted-pdf" });
  });
});

describe("PDF.js assets", () => {
  async function extract(assets: object) {
    const task = getDocument({ data: makeCjkPdf(), verbosity: 0, ...assets });
    const page = await (await task.promise).getPage(1);
    const { items } = await page.getTextContent();
    await task.destroy();
    return items.map((item) => ("str" in item ? item.str : "")).join("");
  }

  it("reads CJK text only with the shipped CMap files", async () => {
    expect(await extract({})).not.toContain(CJK_TEXT);
    expect(await extract(pdfJsAssetUrls("node_modules/pdfjs-dist/"))).toContain(CJK_TEXT);
  });
});
