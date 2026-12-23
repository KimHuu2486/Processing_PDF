// @vitest-environment node
import { canvases, livePixels } from "../../test/canvas";

import { degrees, PDFDocument, rgb } from "@cantoo/pdf-lib";
import { describe, expect, it, vi } from "vitest";

import { embedTextFont } from "../../pdf/textFont";
import { blockDifference, decodeImage, popplerRender, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import type { PdfToImagesInput } from "./operation";
import pdfToImages from "./pdf-to-images.op";

/** Upright, rotated and offset pages of different sizes with Vietnamese text. */
async function mixedPdf(name = "Báo cáo.pdf") {
  const document = await PDFDocument.create();
  const font = await embedTextFont(document);
  [0, 90, 180, 270].forEach((rotation, index) => {
    const page = document.addPage([300 + 20 * index, 400]);
    page.setMediaBox(-40, 25, 300 + 20 * index, 400);
    page.setCropBox(-20, 45, 240 + 20 * index, 320);
    page.setRotation(degrees(rotation));
    page.drawRectangle({ x: -20, y: 45, width: 60, height: 30, color: rgb(0.8, 0.1, 0.1) });
    font.drawText(page, `Trang số ${index + 1}: Tiếng Việt`, { x: 0, y: 200, size: 16 });
  });
  return inputFile(await document.save(), name);
}

const defaults = { format: "png", dpi: 72 } as const;
const run = (input: Omit<PdfToImagesInput, "format" | "dpi"> & Partial<PdfToImagesInput>) =>
  runOperation(pdfToImages, { ...defaults, ...input });

describe("pdf-to-images operation", () => {
  it.skipIf(withoutNativeTools)("draws every page as poppler does", async () => {
    const file = await mixedPdf();
    const { output } = await run({ file, dpi: 144 });
    const expected = await popplerRender(file.blob, 144);
    expect(output.files).toHaveLength(4);
    for (const [index, { blob }] of output.files.entries()) {
      expect(blockDifference(await decodeImage(blob), expected[index]), `page ${index + 1}`).toBeLessThan(40);
    }
  });

  it("saves only the selected pages, named after their number", async () => {
    const { output, progress } = await run({ file: await mixedPdf(), pages: [2, 0] });
    expect(output.files.map(({ name, mimeType }) => [name, mimeType])).toEqual([
      ["Báo cáo_page-3.png", "image/png"],
      ["Báo cáo_page-1.png", "image/png"],
    ]);
    expect((await decodeImage(output.files[0].blob)).width).toBe(280);
    expect(progress.map(({ fraction }) => fraction)).toEqual([null, 0.5, 1]);
  });

  it("pads page numbers so that files sort in page order", async () => {
    const document = await PDFDocument.create();
    for (let index = 0; index < 10; index += 1) document.addPage([50, 50]);
    const { output } = await run({ file: inputFile(await document.save(), "a.pdf"), pages: [0, 9] });
    expect(output.files.map(({ name }) => name)).toEqual(["a_page-01.png", "a_page-10.png"]);
  });

  it.each([["jpg", "image/jpeg", [0xff, 0xd8, 0xff]], ["webp", "image/webp", [0x52, 0x49, 0x46, 0x46]]] as const)(
    "writes real %s data whose size follows the quality",
    async (format, mimeType, signature) => {
      const file = await mixedPdf();
      const [low, high] = await Promise.all(
        [0.2, 0.95].map(async (quality) => (await run({ file, format, quality, dpi: 150, pages: [0] })).output.files[0]),
      );
      expect(low.mimeType).toBe(mimeType);
      expect([...new Uint8Array(await low.blob.arrayBuffer())].slice(0, signature.length)).toEqual(signature);
      expect(low.blob.size).toBeLessThan(high.blob.size);
    },
  );

  it("explains that the browser cannot write WebP before rendering anything", async () => {
    vi.stubGlobal("OffscreenCanvas", class {
      width = 1;
      getContext() { return {}; }
      async convertToBlob() { return new Blob([], { type: "image/png" }); }
    });
    try {
      await expect(run({ file: await mixedPdf(), format: "webp" })).rejects.toMatchObject({
        info: { code: "unsupported-file", message: { key: "pdf-to-images.no-webp" } },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("warns when a page had to be saved at a lower resolution", async () => {
    const document = await PDFDocument.create();
    document.addPage([100, 100]);
    document.addPage([14_400, 20]);
    const { output } = await run({ file: inputFile(await document.save()), dpi: 144 });
    expect(output.warnings).toEqual([{ key: "pdf-to-images.lower-resolution", params: { pages: "2" } }]);
  });

  it("releases every canvas", async () => {
    canvases.splice(0);
    await run({ file: await mixedPdf() });
    expect(canvases.length).toBeGreaterThan(3);
    expect(livePixels()).toBe(0);
  });

  it.each([{ dpi: 10 }, { dpi: 1200 }, { dpi: Number.NaN }, { quality: 0 }, { quality: 1.5 }, { pages: [] }, { format: "gif" as "png" }])(
    "rejects %j",
    async (invalid) => {
      await expect((async () => run({ file: await mixedPdf(), ...invalid }))()).rejects.toMatchObject({ code: "invalid-input" });
    },
  );
});
