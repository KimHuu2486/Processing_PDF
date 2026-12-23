// @vitest-environment node
import { describe, expect, it } from "vitest";

import { attachmentPdf } from "../../../e2e/fixtures";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { decodedPdf, inspectPdf, outputBytes } from "../../test/pdfTools";
import { addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import { readBookmarks } from "../../pdf/bookmarks";
import extractPages from "./extract-pages.op";

const outputName = "trang.pdf";

describe("extract pages", () => {
  it("saves the chosen pages in the chosen order, with their geometry", async () => {
    const document = await documentOf([{}, { media: [10, 20, 200, 300], crop: [20, 30, 150, 200], rotation: 90 }, {}]);
    const { output } = await runOperation(extractPages, { file: await fileOf(document), pageIndices: [2, 1], outputName });
    const bytes = await outputBytes(output);
    const report = await inspectPdf(bytes);
    expect(report.pages).toEqual(["P3", "P2"]);
    expect(report.boxes[1]).toEqual({ crop: [20, 30, 170, 230], media: [10, 20, 210, 320], rotation: 90 });
    const decoded = await decodedPdf(bytes);
    expect(decoded).toContain("(P2)");
    expect(decoded).not.toContain("(P1)");
  });

  it("keeps bookmarks to the chosen pages and reports the others", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    document.setTitle("Tài liệu gốc");
    const { output } = await runOperation(extractPages, { file: await fileOf(document), pageIndices: [2, 1], outputName });
    const result = await openOutput(output);
    expect(readBookmarks(result)).toEqual([
      { title: "Chương 1", pageIndex: null, open: true, children: [
        { title: "Mục 1.1", pageIndex: 1, view: ["XYZ", 0, 321, null], open: false, children: [] },
      ] },
      { title: "Phụ lục", pageIndex: 0, view: ["Fit"], open: false, children: [] },
    ]);
    expect(result.getTitle()).toBe("Tài liệu gốc");
    expect(output.warnings).toEqual([{ key: "core.copy.bookmarks-removed" }]);
  });

  it("leaves attachments of the whole document out and says so", async () => {
    const { bytes } = await attachmentPdf();
    const { output } = await runOperation(extractPages, { file: inputFile(bytes), pageIndices: [0], outputName });
    expect(output.warnings).toEqual([{ key: "core.copy.attachments-removed" }]);
    expect(await decodedPdf(await outputBytes(output))).not.toContain("EmbeddedFile");
  });

  it("rejects an empty selection and a missing page", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    await expect(runOperation(extractPages, { file, pageIndices: [], outputName })).rejects.toMatchObject({
      info: { message: { key: "extract-pages.error.empty" } },
    });
    await expect(runOperation(extractPages, { file, pageIndices: [1], outputName })).rejects.toMatchObject({
      info: { message: { key: "core.error.page-missing", params: { page: 2 } } },
    });
  });
});
