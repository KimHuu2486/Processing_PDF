// @vitest-environment node
import { PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readBookmarks } from "../../pdf/bookmarks";
import { openOutput, runOperation } from "../../test/operation";
import { inspectPdf, outputBytes, qpdfJson } from "../../test/pdfTools";
import { addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import insertBlankPages from "./insert-blank-pages.op";

const outputName = "chen.pdf";

describe("insert blank pages", () => {
  it("inserts at the start, in the middle and at the end, sized like the neighbour as displayed", async () => {
    const document = await documentOf([{ media: [0, 0, 100, 200] }, { media: [5, 5, 300, 500], crop: [10, 10, 200, 400], rotation: 90 }]);
    const { output } = await runOperation(insertBlankPages, {
      file: await fileOf(document),
      insertions: [{ position: 2, count: 1 }, { position: 0, count: 1 }, { position: 1, count: 2 }],
      outputName,
    });
    const report = await inspectPdf(await outputBytes(output));
    expect(report.pages).toEqual(["", "P1", "", "", "P2", ""]);
    expect(report.boxes.map(({ media }) => media.slice(2))).toEqual([[100, 200], [100, 200], [100, 200], [100, 200], [305, 505], [400, 200]]);
    expect(report.boxes[5].rotation).toBe(0);
  });

  it("uses a given paper size", async () => {
    const { output } = await runOperation(insertBlankPages, {
      file: await fileOf(await documentOf(plainPages(1))),
      insertions: [{ position: 1, count: 1, size: { width: 595.28, height: 841.89 } }],
      outputName,
    });
    expect((await inspectPdf(await outputBytes(output))).boxes[1].media).toEqual([0, 0, 595.28, 841.89]);
  });

  it("keeps bookmarks on their pages and page labels on theirs", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    document.catalog.set(PDFName.of("PageLabels"), document.context.obj({ Nums: [0, { S: "r" }, 2, { S: "D" }] }));
    const { output } = await runOperation(insertBlankPages, {
      file: await fileOf(document),
      insertions: [{ position: 1, count: 1 }],
      outputName,
    });
    expect(readBookmarks(await openOutput(output))).toMatchObject([
      { title: "Chương 1", pageIndex: 0, children: [{ title: "Mục 1.1", pageIndex: 2 }] },
      { title: "Phụ lục", pageIndex: 3 },
    ]);
    const { pagelabels } = (await qpdfJson(await outputBytes(output), "pagelabels")) as { pagelabels: { index: number }[] };
    expect(pagelabels.map(({ index }) => index)).toEqual([0, 3]);
  });

  it.each([
    { insertions: [] },
    { insertions: [{ position: 0, count: 0 }] },
    { insertions: [{ position: 3, count: 1 }] },
    { insertions: [{ position: 0, count: 1, size: { width: 0, height: 10 } }] },
    { insertions: [{ position: 0, count: 1, size: { width: 20_000, height: 10 } }] },
  ])("rejects %j", async ({ insertions }) => {
    const file = await fileOf(await documentOf(plainPages(2)));
    await expect(runOperation(insertBlankPages, { file, insertions, outputName })).rejects.toMatchObject({ code: "invalid-input" });
  });
});
