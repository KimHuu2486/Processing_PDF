// @vitest-environment node
import { describe, expect, it } from "vitest";

import { readBookmarks } from "../../pdf/bookmarks";
import { openOutput, runOperation } from "../../test/operation";
import { inspectPdf, outputBytes } from "../../test/pdfTools";
import { addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import mergeAlternate from "./merge-alternate.op";

const outputName = "xen-ke.pdf";
/** Sizes tell the files apart: file f, page p is (100 f) x (200 + p). */
const source = async (file: number, count: number) =>
  fileOf(await documentOf(Array.from({ length: count }, (_, index) => ({ media: [0, 0, 100 * file, 201 + index] as [number, number, number, number] }))), `${file}.pdf`);
const order = async (output: Parameters<typeof outputBytes>[0]) =>
  (await inspectPdf(await outputBytes(output))).boxes.map(({ media }) => `${media[2] / 100}.${media[3] - 200}`);

describe("merge alternating pages", () => {
  it("takes turns between files and appends what is left of the longer one", async () => {
    const { output } = await runOperation(mergeAlternate, {
      sources: [{ file: await source(1, 4), reverse: false }, { file: await source(2, 2), reverse: false }],
      outputName,
    });
    expect(await order(output)).toEqual(["1.1", "2.1", "1.2", "2.2", "1.3", "1.4"]);
  });

  it("reads a file from its end when asked, as for back sides scanned in one go", async () => {
    const { output } = await runOperation(mergeAlternate, {
      sources: [{ file: await source(1, 2), reverse: false }, { file: await source(2, 3), reverse: true }, { file: await source(3, 1), reverse: false }],
      outputName,
    });
    expect(await order(output)).toEqual(["1.1", "2.3", "3.1", "1.2", "2.2", "2.1"]);
  });

  it("keeps the bookmarks of every file on the right pages", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    const { output } = await runOperation(mergeAlternate, {
      sources: [{ file: await fileOf(document), reverse: false }, { file: await fileOf(document), reverse: true }],
      outputName,
    });
    const bookmarks = readBookmarks(await openOutput(output));
    expect(bookmarks.map(({ title, pageIndex }) => [title, pageIndex])).toEqual([
      ["Chương 1", 0], ["Phụ lục", 4], ["Chương 1", 5], ["Phụ lục", 1],
    ]);
  });

  it("needs two files and names the broken one", async () => {
    const file = await source(1, 1);
    await expect(runOperation(mergeAlternate, { sources: [{ file, reverse: false }], outputName })).rejects.toMatchObject({
      info: { message: { key: "merge.error.too-few" } },
    });
    const broken = { ...file, name: "hỏng.pdf", blob: new Blob(["not a pdf"]) };
    await expect(
      runOperation(mergeAlternate, { sources: [{ file, reverse: false }, { file: broken, reverse: false }], outputName }),
    ).rejects.toMatchObject({ code: "corrupt-pdf", info: { file: "hỏng.pdf" } });
  });
});
