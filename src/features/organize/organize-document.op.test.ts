// @vitest-environment node
import { PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { attachmentPdf, formPdf, metadataPdf } from "../../../e2e/fixtures";
import { readBookmarks } from "../../pdf/bookmarks";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { inspectPdf, listedAttachments, outputBytes, qpdfJson } from "../../test/pdfTools";
import { addLink, addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import type { OrganizedPage } from "./operation";
import organize from "./organize.op";

const outputName = "sap-xep.pdf";
const page = (pageIndex: number, rest: Partial<OrganizedPage> = {}): OrganizedPage => ({ pageIndex, rotation: 0, ...rest });
const blank = (like: number, rotation: OrganizedPage["rotation"] = 0) => page(like, { isBlank: true, rotation });

describe("organize: blank pages", () => {
  const twoSizes = () =>
    documentOf([{ media: [0, 0, 100, 200] }, { media: [5, 5, 300, 500], crop: [10, 10, 200, 400], rotation: 90 }]);

  it("adds them at the start, in the middle and at the end, sized like a page as displayed", async () => {
    const { output } = await runOperation(organize, {
      file: await fileOf(await twoSizes()),
      pages: [blank(0), page(0), blank(0), blank(0, 90), page(1), blank(1)],
      outputName,
    });
    const report = await inspectPdf(await outputBytes(output));
    expect(report.pages).toEqual(["", "P1", "", "", "P2", ""]);
    expect(report.boxes.map(({ media }) => media.slice(2))).toEqual([
      [100, 200], [100, 200], [100, 200], [200, 100], [305, 505], [400, 200],
    ]);
    expect(report.boxes[5].rotation).toBe(0);
  });

  it("adds them to pages in another order", async () => {
    const { output } = await runOperation(organize, {
      file: await fileOf(await twoSizes()),
      pages: [page(1), blank(1), page(0)],
      outputName,
    });
    const report = await inspectPdf(await outputBytes(output));
    expect(report.pages).toEqual(["P2", "", "P1"]);
    expect(report.boxes[1].media.slice(2)).toEqual([400, 200]);
  });

  it("keeps bookmarks, page labels and working form fields when no page is moved or removed", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    document.catalog.set(PDFName.of("PageLabels"), document.context.obj({ Nums: [0, { S: "r" }, 2, { S: "D" }] }));
    const { output } = await runOperation(organize, {
      file: await fileOf(document),
      pages: [page(0), blank(0), page(1), page(2, { rotation: 90 })],
      outputName,
    });
    expect(output.warnings).toEqual([]);
    expect(readBookmarks(await openOutput(output))).toMatchObject([
      { title: "Chương 1", pageIndex: 0, children: [{ title: "Mục 1.1", pageIndex: 2 }] },
      { title: "Phụ lục", pageIndex: 3 },
    ]);
    const { pagelabels } = (await qpdfJson(await outputBytes(output), "pagelabels")) as { pagelabels: { index: number }[] };
    expect(pagelabels.map(({ index }) => index)).toEqual([0, 3]);

    const form = await runOperation(organize, {
      file: inputFile((await formPdf()).bytes),
      pages: [page(0), blank(0)],
      outputName,
    });
    expect((await openOutput(form.output)).getForm().getFields()).toHaveLength(6);
    expect(form.output.warnings).toEqual([]);
  });

  it("needs a page that is not blank, and limits how many are blank", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    await expect(runOperation(organize, { file, pages: [blank(0)], outputName })).rejects.toMatchObject({
      info: { message: { key: "organize.error.last-page" } },
    });
    const pages = [page(0), ...Array.from({ length: 1001 }, () => blank(0))];
    await expect(runOperation(organize, { file, pages, outputName })).rejects.toMatchObject({
      info: { message: { key: "organize.error.too-many-blank" } },
    });
  });
});

describe("organize: what belongs to the document", () => {
  it("keeps rotation, links and bookmarks when the order is reversed", async () => {
    const document = await documentOf([{ rotation: 90 }, {}, {}]);
    addOutline(document);
    addLink(document.getPage(0), document.getPage(2));
    const { output } = await runOperation(organize, {
      file: await fileOf(document),
      pages: [page(2), page(1), page(0)],
      outputName,
    });
    const report = await inspectPdf(await outputBytes(output));
    expect(report.pages).toEqual(["P3", "P2", "P1"]);
    expect(report.boxes.map(({ rotation }) => rotation)).toEqual([0, 0, 90]);
    expect(readBookmarks(await openOutput(output))).toMatchObject([
      { title: "Chương 1", pageIndex: 2, children: [{ title: "Mục 1.1", pageIndex: 1 }] },
      { title: "Phụ lục", pageIndex: 0 },
    ]);
    expect(output.warnings).toEqual([]);
  });

  it("says which bookmarks are gone when their page is removed", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    const { output } = await runOperation(organize, {
      file: await fileOf(document),
      pages: [page(0), page(1)],
      outputName,
    });
    expect(readBookmarks(await openOutput(output)).map(({ title }) => title)).toEqual(["Chương 1"]);
    expect(output.warnings).toContainEqual({ key: "core.copy.bookmarks-removed" });
  });

  it("keeps attached files and the title", async () => {
    const attached = await attachmentPdf();
    // Two copies of the page make the operation write a new document.
    const pages = [page(0), page(0)];
    const { output } = await runOperation(organize, { file: inputFile(attached.bytes), pages, outputName });
    expect(await listedAttachments(await outputBytes(output))).toContain("ghi-chu.txt");

    const titled = await metadataPdf();
    const named = await runOperation(organize, { file: inputFile(titled.bytes), pages, outputName });
    expect((await openOutput(named.output)).getTitle()).toBe(titled.title);
  });

  it("warns that form fields may stop working when pages change places", async () => {
    const { output } = await runOperation(organize, {
      file: inputFile((await formPdf()).bytes),
      pages: [page(0), page(0)],
      outputName,
    });
    expect(output.warnings).toContainEqual({ key: "core.copy.form-detached", params: { pages: "1" } });
  });
});
