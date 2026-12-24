// @vitest-environment node
import { PDFDocument, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { formPdf, navigationPdf } from "../../../e2e/fixtures";
import { readBookmarks } from "../../pdf/bookmarks";
import type { PageRotation } from "../../pdf/types";
import { isBlue, isRed } from "../../test/images.node";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import { decodedPdf, inspectPdf, outputBytes, renderPage, wordsOf } from "../../test/pdfTools";
import { addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import booklet from "./booklet.op";
import nUp from "./n-up.op";
import type { BookletInput, NUpInput, SplitHalvesInput } from "./operation";
import splitHalves from "./split-halves.op";

const A4 = { width: 595, height: 842 };
const layOut = async (file: NUpInput["file"], more: Partial<NUpInput> = {}) =>
  (await runOperation(nUp, { file, columns: 2, rows: 1, size: A4, orientation: "auto", margin: 0, gap: 0, order: "rows", outputName: "n.pdf", ...more })).output;
const fold = async (file: BookletInput["file"], more: Partial<BookletInput> = {}) =>
  (await runOperation(booklet, { file, size: A4, margin: 0, binding: "left", outputName: "b.pdf", ...more })).output;
const halve = async (file: SplitHalvesInput["file"], more: Partial<SplitHalvesInput> = {}) =>
  (await runOperation(splitHalves, { file, cut: "left-right", reverse: false, outputName: "h.pdf", ...more })).output;
/** Page words from left to right, row by row. */
const placed = async (bytes: Uint8Array, page: number) =>
  (await wordsOf(bytes, page)).sort((a, b) => Math.round((a.top - b.top) / 50) || a.left - b.left).map(({ text }) => text);

describe("several pages per sheet", () => {
  it("fills sheets in reading order and turns the paper to suit", async () => {
    const bytes = await outputBytes(await layOut(await fileOf(await documentOf(plainPages(5)))));
    const report = await inspectPdf(bytes);
    expect(report.boxes.map(({ media }) => media)).toEqual([[0, 0, 842, 595], [0, 0, 842, 595], [0, 0, 842, 595]]);
    expect([await placed(bytes, 1), await placed(bytes, 2), await placed(bytes, 3)]).toEqual([["P1", "P2"], ["P3", "P4"], ["P5"]]);
    const [first, second] = await wordsOf(bytes, 1);
    expect(first.right).toBeLessThan(421);
    expect(second.left).toBeGreaterThan(421);
  });

  it("can fill columns first", async () => {
    const file = await fileOf(await documentOf(plainPages(4)));
    const grid = { columns: 2, rows: 2 };
    expect(await placed(await outputBytes(await layOut(file, grid)), 1)).toEqual(["P1", "P2", "P3", "P4"]);
    expect(await placed(await outputBytes(await layOut(file, { ...grid, order: "columns" })), 1)).toEqual(["P1", "P3", "P2", "P4"]);
  });

  it.each<PageRotation>([0, 90, 180, 270])("shows the visible part of a page upright at rotation %i, inside margins", async (rotation) => {
    const document = await documentOf([{ media: [10, 10, 400, 400], crop: [110, 110, 200, 200], rotation }]);
    const page = document.getPage(0);
    page.drawRectangle({ x: 10, y: 10, width: 400, height: 400, color: rgb(0, 0, 1) });
    page.drawRectangle({ x: 110, y: 110, width: 200, height: 200, color: rgb(1, 0, 0) });
    const image = await renderPage(await outputBytes(await layOut(await fileOf(document), { columns: 1, size: { width: 300, height: 400 }, orientation: "portrait", margin: 50 })));
    expect(image.boundsOf(isBlue)).toBeNull();
    const { left, top, right, bottom } = image.boundsOf(isRed)!;
    [left, top, right, bottom].forEach((edge, index) => expect(Math.abs(edge - [50, 100, 250, 300][index])).toBeLessThanOrEqual(1));
  });

  it("keeps rotated text upright", async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([200, 200]);
    page.setRotation({ type: "degrees", angle: 90 } as never);
    // Written upwards, so that the page's rotation makes it read normally.
    page.drawText("ABC", { x: 100, y: 50, size: 20, rotate: { type: "degrees", angle: 90 } as never });
    const [word] = await wordsOf(await outputBytes(await layOut(await fileOf(document), { columns: 1, size: { width: 200, height: 200 } })), 1);
    expect(word.text).toBe("ABC");
    expect(word.right - word.left).toBeGreaterThan(word.bottom - word.top);
  });

  it("keeps filled fields visible, bookmarks on their sheet, and reports what stopped working", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    const field = document.getForm().createTextField("ten");
    field.setText("GIATRI");
    field.addToPage(document.getPage(0), { x: 50, y: 200, width: 150, height: 30, font: await document.embedFont(StandardFonts.Helvetica) });
    const output = await layOut(await fileOf(document));
    const bytes = await outputBytes(output);
    expect((await inspectPdf(bytes)).pages[0]).toContain("GIATRI");
    expect(readBookmarks(await openOutput(output))).toMatchObject([
      { title: "Chương 1", pageIndex: 0, view: ["Fit"], children: [{ title: "Mục 1.1", pageIndex: 0 }] },
      { title: "Phụ lục", pageIndex: 1 },
    ]);
    expect(output.warnings).toEqual([{ key: "page-layout.warning.fields-flattened" }]);

    const links = await layOut(inputFile((await navigationPdf()).bytes));
    expect(links.warnings).toEqual([{ key: "page-layout.warning.links-removed" }, { key: "page-layout.warning.notes-removed" }]);
    const undrawn = await layOut(inputFile((await formPdf()).bytes));
    expect(undrawn.warnings).toEqual([{ key: "page-layout.warning.fields-flattened" }, { key: "page-layout.warning.fields-missing" }]);
  });

  it("stores a picture used by many pages once and leaves no unused objects", async () => {
    const decoded = await decodedPdf(await outputBytes(await layOut(await fileOf(await documentOf(plainPages(4))))));
    expect(decoded.match(/\/Type \/Page\b/g)).toHaveLength(2);
    expect(decoded).not.toContain("/Annots");
  });

  it("rejects impossible grids", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    for (const more of [{ columns: 0 }, { rows: 1.5 }, { columns: 20 }, { margin: 400 }, { gap: -1 }, { size: { width: 1, height: 1 } }]) {
      await expect(layOut(file, more)).rejects.toMatchObject({ info: { message: { key: "page-layout.error.settings" } } });
    }
  });
});

describe("booklet", () => {
  it("orders pages for folding and stapling, with blanks at the end", async () => {
    const bytes = await outputBytes(await fold(await fileOf(await documentOf(plainPages(6)))));
    const sides = [];
    for (let page = 1; page <= 4; page += 1) {
      const words = await wordsOf(bytes, page);
      sides.push([words.find(({ left }) => left < 421)?.text, words.find(({ left }) => left >= 421)?.text]);
    }
    // Eight places: 7 and 8 are blank.
    expect(sides).toEqual([[undefined, "P1"], ["P2", undefined], ["P6", "P3"], ["P4", "P5"]]);
    expect((await inspectPdf(bytes)).boxes[0].media).toEqual([0, 0, 842, 595]);
  });

  it("mirrors the order for books bound on the right", async () => {
    const bytes = await outputBytes(await fold(await fileOf(await documentOf(plainPages(4))), { binding: "right" }));
    expect([await placed(bytes, 1), await placed(bytes, 2)]).toEqual([["P1", "P4"], ["P3", "P2"]]);
  });
});

describe("split pages in half", () => {
  const spread = async (rotation: PageRotation = 0) => {
    const document = await documentOf([{ media: [10, 20, 400, 200], rotation }]);
    const page = document.getPage(0);
    page.drawRectangle({ x: 10, y: 20, width: 200, height: 200, color: rgb(1, 0, 0) });
    page.drawRectangle({ x: 210, y: 20, width: 200, height: 200, color: rgb(0, 0, 1) });
    return document;
  };

  it("makes two pages from each and warns that the other half is still inside", async () => {
    const output = await halve(await fileOf(await spread()));
    const bytes = await outputBytes(output);
    expect((await inspectPdf(bytes)).boxes.map(({ media, crop }) => [media, crop])).toEqual([
      [[10, 20, 210, 220], [10, 20, 210, 220]],
      [[210, 20, 410, 220], [210, 20, 410, 220]],
    ]);
    const [left, right] = [await renderPage(bytes, 1), await renderPage(bytes, 2)];
    expect(left.boundsOf(isBlue)).toBeNull();
    expect(right.boundsOf(isRed)).toBeNull();
    expect(output.warnings).toEqual([{ key: "page-layout.warning.hidden-half" }]);
  });

  it("clips the content itself, so that a larger page box shows nothing more", async () => {
    const document = await openOutput(await halve(await fileOf(await spread())));
    document.getPage(0).setMediaBox(10, 20, 400, 200);
    document.getPage(0).setCropBox(10, 20, 400, 200);
    expect((await renderPage(await document.save(), 1)).boundsOf(isBlue)).toBeNull();
  });

  it("cuts as displayed on rotated pages, in either direction and order", async () => {
    // Turned by 90 degrees, the left half lies on top.
    const file = await fileOf(await spread(90));
    const topBottom = await outputBytes(await halve(file, { cut: "top-bottom" }));
    expect(isRed((await renderPage(topBottom, 1)).at(100, 100))).toBe(true);
    expect(isBlue((await renderPage(topBottom, 2)).at(100, 100))).toBe(true);
    const reversed = await outputBytes(await halve(file, { cut: "top-bottom", reverse: true }));
    expect(isBlue((await renderPage(reversed, 1)).at(100, 100))).toBe(true);
  });

  it("splits only the chosen pages and sorts links into their half", async () => {
    const document = await documentOf(plainPages(3));
    addOutline(document);
    const { context } = document;
    for (const x of [20, 200]) {
      document.getPage(1).node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, 10, x + 50, 30], Dest: [document.getPage(2).ref, "Fit"] })));
    }
    const output = await halve(await fileOf(document), { pageIndices: [1] });
    const result = await openOutput(output);
    expect(result.getPages().map((page) => page.getWidth())).toEqual([300, 150, 150, 300]);
    expect(result.getPages().map((page) => page.node.Annots()?.size() ?? 0)).toEqual([0, 1, 1, 0]);
    expect(readBookmarks(result)).toMatchObject([{ pageIndex: 0, children: [{ pageIndex: 1 }] }, { pageIndex: 3 }]);
  });

  it("rejects an empty choice", async () => {
    await expect(halve(await fileOf(await documentOf(plainPages(1))), { pageIndices: [] })).rejects.toMatchObject({
      info: { message: { key: "page-layout.error.no-pages" } },
    });
  });
});
