// @vitest-environment node
import { PDFArray, PDFDict, PDFName, PDFNumber, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readBookmarks } from "../../pdf/bookmarks";
import type { PageRotation } from "../../pdf/types";
import { openOutput, runOperation } from "../../test/operation";
import { inspectPdf, outputBytes, renderPage, wordsOf } from "../../test/pdfTools";
import { addLink, addOutline, documentOf, fileOf, plainPages } from "../../test/richPdf";
import { isBlue, isDark, isRed } from "../../test/images.node";
import type { PageMarginsInput, ResizePagesInput } from "./operation";
import pageMargins from "./page-margins.op";
import resizePages from "./resize-pages.op";

const A4 = { width: 595.28, height: 841.89 };
const resize = async (file: ResizePagesInput["file"], overrides: Partial<ResizePagesInput> = {}) =>
  (await runOperation(resizePages, { file, size: A4, orientation: "auto", content: "fit", outputName: "a4.pdf", ...overrides })).output;
const margins = async (file: PageMarginsInput["file"], overrides: Partial<PageMarginsInput> = {}) =>
  (await runOperation(pageMargins, { file, margins: { top: 10, right: 20, bottom: 30, left: 40 }, mode: "expand", outputName: "le.pdf", ...overrides })).output;
const displayed = ({ crop: [left, bottom, right, top], rotation }: { crop: number[]; rotation: number }) => {
  const size = [right - left, top - bottom].map((side) => Math.round(side * 100) / 100);
  return rotation % 180 ? size.reverse() : size;
};

describe("resize pages", () => {
  it("turns the paper to suit each page as displayed", async () => {
    const document = await documentOf([
      { media: [0, 0, 300, 400] },
      { media: [10, 20, 300, 400], crop: [30, 40, 200, 300], rotation: 90 },
      { media: [0, 0, 500, 200] },
    ]);
    const { boxes, pages } = await inspectPdf(await outputBytes(await resize(await fileOf(document))));
    expect(boxes.map(displayed)).toEqual([[595.28, 841.89], [841.89, 595.28], [841.89, 595.28]]);
    expect(pages).toEqual(["P1", "P2", "P3"]);
  });

  it.each<PageRotation>([0, 90, 180, 270])("scales content to fit and centres it at rotation %i", async (rotation) => {
    const document = await documentOf([{ media: [7, 9, 300, 300], crop: [57, 59, 200, 200], rotation }]);
    const page = document.getPage(0);
    page.drawRectangle({ x: 57, y: 59, width: 200, height: 200, color: rgb(1, 0, 0) });
    // Outside the visible box: it must not appear in the new borders.
    page.drawRectangle({ x: 7, y: 9, width: 40, height: 300, color: rgb(0, 0, 1) });
    const image = await renderPage(await outputBytes(await resize(await fileOf(document), { size: { width: 400, height: 600 }, orientation: "portrait" })));
    expect([image.width, image.height]).toEqual([400, 600]);
    const { left, top, right, bottom } = image.boundsOf(isRed)!;
    [left, top, right, bottom].forEach((edge, index) => expect(edge).toBeCloseTo([0, 100, 400, 500][index], -0.5));
    expect(image.boundsOf(isBlue)).toBeNull();
  });

  it("moves links, form fields and bookmark targets with the content", async () => {
    const document = await documentOf(plainPages(3));
    const [first, second] = document.getPages();
    addLink(first, second, [50, 60, 150, 80]);
    addOutline(document);
    const field = document.getForm().createTextField("ten");
    field.setText("Gia tri");
    field.addToPage(first, { x: 50, y: 200, width: 100, height: 20, borderWidth: 0, backgroundColor: rgb(1, 0, 0), font: await document.embedFont(StandardFonts.Helvetica) });
    const output = await resize(await fileOf(document), { size: { width: 600, height: 800 } });
    const result = await openOutput(output);
    const annotations = result.getPage(0).node.Annots()!.asArray().map((ref) => result.context.lookup(ref, PDFDict));
    const rect = annotations[0].lookup(PDFName.of("Rect"), PDFArray).asRectangle();
    expect(rect).toEqual({ x: 100, y: 120, width: 200, height: 40 });
    expect(annotations[0].lookup(PDFName.of("Dest"), PDFArray).lookup(3, PDFNumber).asNumber()).toBe(400);
    expect(readBookmarks(result)[0].children[0].view).toEqual(["XYZ", 0, 642, null]);
    expect(result.getForm().getTextField("ten").getText()).toBe("Gia tri");
    const ink = (await renderPage(await outputBytes(output))).boundsOf(isRed)!;
    expect([ink.left, ink.top, ink.right, ink.bottom].map((edge, index) => Math.abs(edge - [100, 360, 300, 400][index]) <= 1)).toEqual([true, true, true, true]);
    expect(output.warnings).toEqual([]);
  });

  it("scales pattern fills together with the shapes they fill", async () => {
    const document = await documentOf([{ media: [0, 0, 100, 100] }]);
    const { context } = document;
    const page = document.getPage(0);
    // A gradient from red (x = 0) to blue (x = 100).
    const pattern = context.obj({ PatternType: 2, Shading: { ShadingType: 2, ColorSpace: "DeviceRGB", Coords: [0, 0, 100, 0], Extend: [true, true], Function: { FunctionType: 2, Domain: [0, 1], C0: [1, 0, 0], C1: [0, 0, 1], N: 1 } } });
    page.node.normalizedEntries().Resources.set(PDFName.of("Pattern"), context.obj({ Grad: context.register(pattern) }));
    page.node.addContentStream(context.register(context.stream("/Pattern cs /Grad scn 0 0 100 100 re f")));
    const image = await renderPage(await outputBytes(await resize(await fileOf(document), { size: { width: 300, height: 300 } })));
    expect(image.at(150, 100)).toEqual([127, 0, 127].map((value) => expect.closeTo(value, -1)));
    expect(isBlue(image.at(295, 100))).toBe(true);
  });

  it("keeps the content size when asked and warns if it no longer fits", async () => {
    const file = await fileOf(await documentOf([{ media: [0, 0, 300, 400] }, { media: [0, 0, 800, 1000] }]));
    const output = await resize(file, { content: "keep" });
    const word = (await wordsOf(await outputBytes(output))).find(({ text }) => text === "P1")!;
    expect(word.left).toBeCloseTo(50 + (595.28 - 300) / 2, 0);
    expect(output.warnings).toEqual([{ key: "page-size.warning.cut-off", params: { pages: "2" } }]);
  });

  it("rejects impossible paper and page choices", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    await expect(resize(file, { size: { width: 0, height: 5 } })).rejects.toMatchObject({ info: { message: { key: "page-size.error.paper" } } });
    await expect(resize(file, { pageIndices: [] })).rejects.toMatchObject({ info: { message: { key: "page-size.error.no-pages" } } });
  });
});

describe("page margins", () => {
  it.each<PageRotation>([0, 90, 180, 270])("adds space on the sides as displayed at rotation %i", async (rotation) => {
    const document = await documentOf([{ media: [5, 5, 300, 300], crop: [55, 65, 200, 100], rotation }]);
    document.getPage(0).drawRectangle({ x: 5, y: 5, width: 300, height: 300, color: rgb(1, 0, 0) });
    const image = await renderPage(await outputBytes(await margins(await fileOf(document))));
    const [width, height] = rotation % 180 ? [100, 200] : [200, 100];
    expect([image.width, image.height]).toEqual([width + 60, height + 40]);
    expect(image.boundsOf(isRed)).toEqual({ left: 40, top: 10, right: 40 + width, bottom: 10 + height });
  });

  it("can keep the paper size and shrink the content", async () => {
    const document = await documentOf([{ media: [0, 0, 200, 200] }, {}]);
    document.getPage(0).drawRectangle({ x: 0, y: 0, width: 200, height: 200, color: rgb(1, 0, 0) });
    const output = await margins(await fileOf(document), { mode: "shrink", margins: { top: 0, right: 50, bottom: 50, left: 50 }, pageIndices: [0] });
    const bytes = await outputBytes(output);
    const image = await renderPage(bytes);
    expect([image.width, image.height]).toEqual([200, 200]);
    const { left, top, right, bottom } = image.boundsOf(isRed)!;
    [left, top, right, bottom].forEach((edge, index) => expect(Math.abs(edge - [50, 25, 150, 125][index])).toBeLessThanOrEqual(1));
    expect((await renderPage(bytes, 2)).boundsOf(isDark)).not.toBeNull();
  });

  it("rejects negative, empty and excessive margins", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const zero = { top: 0, right: 0, bottom: 0, left: 0 };
    await expect(margins(file, { margins: { ...zero, top: -1 } })).rejects.toMatchObject({ info: { message: { key: "page-size.error.margins" } } });
    await expect(margins(file, { margins: zero })).rejects.toMatchObject({ info: { message: { key: "page-size.error.margins" } } });
    await expect(margins(file, { mode: "shrink", margins: { ...zero, left: 299 } })).rejects.toMatchObject({
      info: { message: { key: "page-size.error.page-too-small", params: { page: 1 } } },
    });
  });
});
