// @vitest-environment node
import { describe, expect, it } from "vitest";

import { attachmentPdf } from "../../../e2e/fixtures";
import { readBookmarks } from "../../pdf/bookmarks";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { listedAttachments, outputBytes } from "../../test/pdfTools";
import { addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import merge from "./merge.op";

describe("merge: what belongs to the documents", () => {
  it("keeps the bookmarks and the attached files of every file", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    const { output } = await runOperation(merge, {
      files: [await fileOf(document), inputFile((await attachmentPdf()).bytes), await fileOf(document)],
      outputName: "gop.pdf",
    });
    const bookmarks = readBookmarks(await openOutput(output));
    expect(bookmarks.map(({ title, pageIndex }) => [title, pageIndex])).toEqual([
      ["Chương 1", 0], ["Phụ lục", 2], ["Chương 1", 4], ["Phụ lục", 6],
    ]);
    expect(await listedAttachments(await outputBytes(output))).toContain("ghi-chu.txt");
    expect(output.warnings).toEqual([]);
  });
});
