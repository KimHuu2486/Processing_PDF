// @vitest-environment node
import { PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { formPdf } from "../../../e2e/fixtures";
import type { Bookmark } from "../../pdf/bookmarkTree";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { decodedPdf, inspectPdf, outputBytes, qpdfJson } from "../../test/pdfTools";
import { addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import readBookmarksOperation from "./read-bookmarks.op";
import writeBookmarksOperation from "./write-bookmarks.op";

const outputName = "muc-luc.pdf";
const read = async (file: ReturnType<typeof inputFile>) =>
  JSON.parse(new TextDecoder().decode(await outputBytes((await runOperation(readBookmarksOperation, { file })).output))) as {
    pageCount: number; bookmarks: Bookmark[];
  };
type Outline = { title: string; destpageposfrom1: number | null; kids: Outline[]; open: boolean };
const outlineOf = async (bytes: Uint8Array) => (await qpdfJson(bytes, "outlines")).outlines as Outline[];
const summary = (items: Outline[]): unknown[] => items.map(({ title, destpageposfrom1, kids }) => [title, destpageposfrom1, summary(kids)]);

describe("bookmarks", () => {
  it("reads nested titles, named destinations and views", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    expect(await read(await fileOf(document))).toEqual({
      pageCount: 3,
      bookmarks: [
        { title: "Chương 1", pageIndex: 0, view: ["Fit"], open: true, children: [
          { title: "Mục 1.1", pageIndex: 1, view: ["XYZ", 0, 321, null], open: false, children: [] },
        ] },
        { title: "Phụ lục", pageIndex: 2, view: ["Fit"], open: false, children: [] },
      ],
    });
  });

  it("returns an empty list without an outline and survives a loop", async () => {
    expect((await read(await fileOf(await documentOf(plainPages(1))))).bookmarks).toEqual([]);
    const document = await documentOf(plainPages(3));
    addOutline(document);
    const { context, catalog } = document;
    const root = context.lookup(catalog.get(PDFName.of("Outlines"))) as ReturnType<typeof context.obj>;
    const first = context.lookup((root as unknown as Map<PDFName, never>).get(PDFName.of("First"))) as unknown as Map<PDFName, unknown>;
    first.set(PDFName.of("Next"), (root as unknown as Map<PDFName, unknown>).get(PDFName.of("First")));
    expect((await read(await fileOf(document))).bookmarks.map(({ title }) => title)).toEqual(["Chương 1"]);
  });

  it("writes a nested tree that qpdf reads back, and keeps style and links", async () => {
    const bookmarks: Bookmark[] = [
      { title: "Phần 😀 một", pageIndex: 2, open: true, bold: true, color: [1, 0, 0], children: [
        { title: "1.1 (ngoặc) \\", pageIndex: 0, view: ["XYZ", null, 200, null], children: [{ title: "Sâu", pageIndex: 1, children: [] }] },
        { title: "Trang web", pageIndex: null, uri: "https://example.com/tìm?q=(a)", italic: true, children: [] },
      ] },
      { title: "Tiêu đề", pageIndex: null, children: [] },
    ];
    const { output } = await runOperation(writeBookmarksOperation, { file: await fileOf(await documentOf(plainPages(3))), bookmarks, outputName });
    const bytes = await outputBytes(output);
    await inspectPdf(bytes);
    expect(summary(await outlineOf(bytes))).toEqual([
      ["Phần 😀 một", 3, [["1.1 (ngoặc) \\", 1, [["Sâu", 2, []]]], ["Trang web", null, []]]],
      ["Tiêu đề", null, []],
    ]);
    const again = (await read(inputFile(bytes))).bookmarks;
    expect(again[0]).toMatchObject({ bold: true, color: [1, 0, 0], open: true });
    expect(again[0].children[0]).toMatchObject({ view: ["XYZ", null, 200, null], open: false });
    expect(again[0].children[1]).toMatchObject({ uri: "https://example.com/t%C3%ACm?q=%28a%29", italic: true });
  });

  it("replaces old bookmarks completely and leaves the rest of the file alone", async () => {
    const { bytes, names } = await formPdf();
    const { PDFDocument } = await import("@cantoo/pdf-lib");
    const document = await PDFDocument.load(bytes);
    document.addPage(); document.addPage();
    addOutline(document);
    const { output } = await runOperation(writeBookmarksOperation, { file: await fileOf(document), bookmarks: [], outputName });
    const result = await outputBytes(output);
    expect(await outlineOf(result)).toEqual([]);
    expect(await decodedPdf(result)).not.toContain(Buffer.from("Chương 1", "utf16le").swap16().toString("hex"));
    expect((await openOutput(output)).getForm().getFields()).toHaveLength(Object.keys(names).length);
  });

  it("never carries script or launch actions, and says so", async () => {
    const document = await documentOf(plainPages(1));
    const { context } = document;
    const [root, item] = [context.nextRef(), context.nextRef()];
    context.assign(root, context.obj({ First: item, Last: item, Count: 1 }));
    context.assign(item, context.obj({ Title: PDFString.of("Run"), Parent: root, A: { S: "URI", URI: PDFString.of("javascript:alert(1)") } }));
    document.catalog.set(PDFName.of("Outlines"), root);
    const file = await fileOf(document);
    const { bookmarks } = await read(file);
    expect(bookmarks).toEqual([{ title: "Run", pageIndex: null, open: false, unsupported: true, children: [] }]);
    const { output } = await runOperation(writeBookmarksOperation, { file, bookmarks, outputName });
    expect(output.warnings).toEqual([{ key: "bookmarks.warning.actions-removed" }]);
    expect(await decodedPdf(await outputBytes(output))).not.toContain("javascript:");
  });

  const leaf = { title: "a", pageIndex: 0, children: [] };
  it.each<[string, Bookmark, string]>([
    ["an empty title", { ...leaf, title: " " }, "bookmarks.error.title"],
    ["a missing page", { ...leaf, pageIndex: 7 }, "core.error.page-missing"],
    ["a script link", { ...leaf, pageIndex: null, uri: "javascript:alert(1)" }, "bookmarks.error.link"],
    ["a nested bad title", { ...leaf, children: [{ ...leaf, title: "" }] }, "bookmarks.error.title"],
    ["an unknown view", { ...leaf, view: ["Zoom", 1] }, "core.error.invalid-input"],
  ])("rejects %s", async (_, bookmark, key) => {
    const file = await fileOf(await documentOf(plainPages(1)));
    await expect(runOperation(writeBookmarksOperation, { file, bookmarks: [bookmark], outputName })).rejects.toMatchObject({
      code: "invalid-input", info: { message: { key } },
    });
  });
});
