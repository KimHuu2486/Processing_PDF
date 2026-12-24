import { PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { makePng } from "../../../e2e/fixtures";
import { inputFile, openOutput, pdfInput, runOperation } from "../../test/operation";
import type { PageRotation } from "../../pdf/types";
import organize from "./organize.op";

const outputName = "organized.pdf";

describe("organize operation", () => {
  it("reorders, rotates and deletes pages", async () => {
    const { output } = await runOperation(organize, {
      file: await pdfInput([[100, 200], [110, 210], [120, 220]], { rotations: [0, 0, 270] }),
      pages: [
        { pageIndex: 2, rotation: 180 },
        { pageIndex: 0, rotation: 180 },
      ],
      outputName,
    });
    const pages = (await openOutput(output)).getPages();
    expect(pages.map((page) => page.getSize())).toEqual([
      { width: 120, height: 220 },
      { width: 100, height: 200 },
    ]);
    expect(pages.map((page) => page.getRotation().angle)).toEqual([90, 180]);
  });

  it("keeps one copy of an image that many pages share", async () => {
    const document = await PDFDocument.create();
    const image = await document.embedPng(new Uint8Array(makePng(64, 64)));
    for (let index = 0; index < 20; index += 1) {
      document.addPage([200, 300]).drawImage(image, { x: 20, y: 70, width: 160, height: 160 });
    }
    const { output } = await runOperation(organize, {
      file: inputFile(await document.save()),
      pages: Array.from({ length: 20 }, (_, index) => ({ pageIndex: 19 - index, rotation: 0 as const })),
      outputName,
    });
    const result = await openOutput(output);
    const images = result.context
      .enumerateIndirectObjects()
      .filter(
        ([, object]) =>
          object instanceof PDFRawStream &&
          object.dict.get(PDFName.of("Subtype"))?.toString() === "/Image",
      );
    expect(result.getPageCount()).toBe(20);
    // One RGB image plus its alpha mask.
    expect(images).toHaveLength(2);
  });

  it("rejects a missing page, an empty list and an invalid rotation", async () => {
    const file = await pdfInput([[100, 100]]);
    await expect(
      runOperation(organize, { file, pages: [{ pageIndex: 1, rotation: 0 }], outputName }),
    ).rejects.toMatchObject({ info: { message: { key: "core.error.page-missing", params: { page: 2 } } } });
    await expect(runOperation(organize, { file, pages: [], outputName })).rejects.toMatchObject({
      info: { message: { key: "organize.error.last-page" } },
    });
    await expect(
      runOperation(organize, { file, pages: [{ pageIndex: 0, rotation: 45 as PageRotation }], outputName }),
    ).rejects.toMatchObject({ code: "invalid-input" });
  });
});
