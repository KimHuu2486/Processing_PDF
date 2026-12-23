// @vitest-environment node
import { describe, expect, it } from "vitest";

import { formPdf } from "../../../e2e/fixtures";
import { readBookmarks } from "../../pdf/bookmarks";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { inspectPdf, outputBytes } from "../../test/pdfTools";
import { addLink, addOutline, documentOf, fileOf } from "../../test/richPdf";
import reversePages from "./reverse-pages.op";

const outputName = "nguoc.pdf";

describe("reverse pages", () => {
  it("reverses the order and keeps rotation, links and bookmarks", async () => {
    const document = await documentOf([{ rotation: 90 }, {}, {}]);
    addOutline(document);
    addLink(document.getPage(0), document.getPage(2));
    const { output } = await runOperation(reversePages, { file: await fileOf(document), outputName });
    const report = await inspectPdf(await outputBytes(output));
    expect(report.pages).toEqual(["P3", "P2", "P1"]);
    expect(report.boxes.map(({ rotation }) => rotation)).toEqual([0, 0, 90]);
    expect(readBookmarks(await openOutput(output))).toMatchObject([
      { title: "Chương 1", pageIndex: 2, children: [{ title: "Mục 1.1", pageIndex: 1 }] },
      { title: "Phụ lục", pageIndex: 0 },
    ]);
    expect(output.warnings).toEqual([]);
  });

  it("warns that form fields may stop working", async () => {
    const { output } = await runOperation(reversePages, { file: inputFile((await formPdf()).bytes), outputName });
    expect(output.warnings).toContainEqual({ key: "core.copy.form-detached", params: { pages: "1" } });
  });
});
