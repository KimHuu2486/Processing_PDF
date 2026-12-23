// @vitest-environment node
import { describe, expect, it } from "vitest";

import { formPdf } from "../../../e2e/fixtures";
import type { PageRotation } from "../../pdf/types";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { inspectPdf, outputBytes, qpdfJson, renderPage } from "../../test/pdfTools";
import { addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import rotate from "./rotate.op";

const outputName = "xoay.pdf";

describe("rotate", () => {
  it("turns only the chosen pages, on top of the rotation they have", async () => {
    const document = await documentOf([{}, { rotation: 270 }, { rotation: 90 }, {}]);
    const { output } = await runOperation(rotate, {
      file: await fileOf(document),
      pages: [{ pageIndex: 0, rotation: 90 }, { pageIndex: 1, rotation: 180 }, { pageIndex: 2, rotation: 270 }],
      outputName,
    });
    const report = await inspectPdf(await outputBytes(output));
    expect(report.boxes.map(({ rotation }) => rotation)).toEqual([90, 90, 0, 0]);
    expect(report.pages).toEqual(["P1", "P2", "P3", "P4"]);
  });

  it("turns clockwise as seen on screen", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const { output } = await runOperation(rotate, { file, pages: [{ pageIndex: 0, rotation: 90 }], outputName });
    const image = await renderPage(await outputBytes(output));
    expect([image.width, image.height]).toEqual([400, 300]);
    // The lower left corner of the page moves to the upper left.
    const ink = image.boundsOf(([r]) => r < 128)!;
    expect(ink.right).toBeLessThan(100);
    expect(ink.bottom).toBeLessThan(100);
  });

  it("keeps form fields, bookmarks and links", async () => {
    const { bytes, names } = await formPdf();
    const { output } = await runOperation(rotate, { file: inputFile(bytes), pages: [{ pageIndex: 0, rotation: 90 }], outputName });
    expect((await openOutput(output)).getForm().getFields().map((field) => field.getName()).sort()).toEqual(Object.values(names).sort());

    const document = await documentOf(plainPages(3));
    addOutline(document);
    const second = await runOperation(rotate, { file: await fileOf(document), pages: [{ pageIndex: 0, rotation: 90 }], outputName });
    expect(JSON.stringify(await qpdfJson(await outputBytes(second.output), "outlines"))).toContain("Chương 1");
  });

  it("rejects an empty, repeated or odd choice", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const attempt = (pages: { pageIndex: number; rotation: number }[]) =>
      runOperation(rotate, { file, pages: pages as { pageIndex: number; rotation: Exclude<PageRotation, 0> }[], outputName });
    await expect(attempt([])).rejects.toMatchObject({ info: { message: { key: "rotate.error.empty" } } });
    await expect(attempt([{ pageIndex: 0, rotation: 45 }])).rejects.toMatchObject({ code: "invalid-input" });
    await expect(attempt([{ pageIndex: 0, rotation: 90 }, { pageIndex: 0, rotation: 90 }])).rejects.toMatchObject({ code: "invalid-input" });
    await expect(attempt([{ pageIndex: 3, rotation: 90 }])).rejects.toMatchObject({ info: { message: { key: "core.error.page-missing" } } });
  });
});
