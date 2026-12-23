// @vitest-environment node
import "../../test/canvas";

import { cmyk, degrees, PDFDocument, PDFHexString, PDFName, type PDFPage, rgb } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { navigationPdf } from "../../../e2e/fixtures";
import { withPdfReader } from "../../pdf/render";
import { embedTextFont } from "../../pdf/textFont";
import { decodeImage, pixel, popplerRender, popplerText, qpdfCheck, type Raster, withoutNativeTools } from "../../test/native";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import grayscale from "./grayscale.op";
import invert from "./invert.op";

const TEXT = "Chữ đỏ: Tiếng Việt";

/** Per page, from the visible top left corner: a red, a cyan and an empty 60 pt square. */
async function colorPdf(rotations = [0], change: (page: PDFPage, document: PDFDocument) => void = () => {}) {
  const document = await PDFDocument.create();
  const font = await embedTextFont(document);
  for (const rotation of rotations) {
    const page = document.addPage([300, 300]);
    page.setMediaBox(-50, 70, 300, 300);
    page.setCropBox(-30, 90, 180, 180);
    page.setRotation(degrees(rotation));
    page.drawRectangle({ x: -30, y: 210, width: 60, height: 60, color: rgb(1, 0, 0) });
    page.drawRectangle({ x: 30, y: 210, width: 60, height: 60, color: cmyk(1, 0, 0, 0) });
    font.drawText(page, TEXT, { x: -20, y: 110, size: 14, color: rgb(0.8, 0, 0) });
    change(page, document);
  }
  return inputFile(await document.save());
}

async function pdfJsRender(file: Blob): Promise<Raster[]> {
  return withPdfReader({ id: "", name: "", blob: file }, async (reader) => {
    const pages: Raster[] = [];
    for (let index = 0; index < reader.pageCount; index += 1) {
      pages.push(await reader.render(index, { scale: 1 }, async (canvas) => decodeImage(await canvas.convertToBlob())));
    }
    return pages;
  });
}

const isGray = ([r, g, b]: number[]) => Math.max(r, g, b) - Math.min(r, g, b) <= 2;
const outputName = "out.pdf";

describe.skipIf(withoutNativeTools)("page-colors operations", () => {
  it.each([["poppler", popplerRender], ["PDF.js", pdfJsRender]] as const)("turn colours gray and invert them in %s", async (_, render) => {
    const file = await colorPdf([0]);
    const [gray] = await render((await runOperation(grayscale, { file, outputName })).output.files[0].blob);
    expect(isGray(pixel(gray, 30, 30))).toBe(true);
    expect(pixel(gray, 30, 30)[0]).toBeCloseTo(76, -1);
    expect(isGray(pixel(gray, 90, 30))).toBe(true);
    expect(pixel(gray, 150, 30)).toEqual([255, 255, 255]);

    const [inverted] = await render((await runOperation(invert, { file, outputName })).output.files[0].blob);
    expect(pixel(inverted, 30, 30)).toEqual([0, 255, 255]);
    expect(pixel(inverted, 150, 30)).toEqual([0, 0, 0]);
    expect(pixel(inverted, 175, 175)).toEqual([0, 0, 0]);
  });

  it("cover the whole visible box of turned pages", async () => {
    const { output } = await runOperation(invert, { file: await colorPdf([90, 180, 270]), outputName });
    await qpdfCheck(output.files[0].blob);
    for (const page of await popplerRender(output.files[0].blob)) {
      for (const [x, y] of [[1, 1], [178, 1], [1, 178], [178, 178], [90, 90]]) {
        const [r, g, b] = pixel(page, x, y);
        // Only the inverted red, the inverted cyan and black occur.
        expect([[0, 255, 255], [0, 0, 0]].some((color) => color.join() === [r, g, b].join()) || (r > 200 && b < 60)).toBe(true);
      }
    }
  });

  it("keep text, links and bookmarks", async () => {
    const { output } = await runOperation(grayscale, { file: await colorPdf(), outputName });
    expect((await popplerText(output.files[0].blob))[0]).toContain(TEXT);
    const navigation = await navigationPdf();
    const result = await openOutput((await runOperation(invert, { file: inputFile(navigation.bytes), outputName })).output);
    expect(result.catalog.has(PDFName.of("Outlines"))).toBe(true);
    expect(result.getPage(0).node.Annots()?.size()).toBe(2);
  });

  it("change only the selected pages", async () => {
    const { output } = await runOperation(grayscale, { file: await colorPdf([0, 0]), pages: [1], outputName });
    const [first, second] = await popplerRender(output.files[0].blob);
    expect(pixel(first, 30, 30)).toEqual([255, 0, 0]);
    expect(isGray(pixel(second, 30, 30))).toBe(true);
  });

  it("are not misplaced by content that leaves a changed coordinate system behind", async () => {
    const append = (content: string) => (page: PDFPage, document: PDFDocument) =>
      page.node.addContentStream(document.context.register(document.context.stream(content)));
    for (const content of ["q 0.1 0 0 0.1 500 500 cm", "Q Q 0.1 0 0 0.1 500 500 cm"]) {
      const file = await colorPdf([0], append(content));
      const [page] = await popplerRender((await runOperation(invert, { file, outputName })).output.files[0].blob);
      expect(pixel(page, 150, 30), content).toEqual([0, 0, 0]);
    }
  });

  it("invert once each when pages share their content", async () => {
    const document = await PDFDocument.create();
    const [first, second] = [document.addPage([100, 100]), document.addPage([100, 100])];
    first.drawRectangle({ x: 0, y: 0, width: 50, height: 100, color: rgb(1, 0, 0) });
    await document.flush();
    const contents = document.context.register(document.context.obj([first.node.normalizedEntries().Contents!.get(0)]));
    for (const { node } of [first, second]) node.set(PDFName.of("Contents"), contents);
    const { output } = await runOperation(invert, { file: inputFile(await document.save()), outputName });
    for (const page of await popplerRender(output.files[0].blob)) expect(pixel(page, 20, 50)).toEqual([0, 255, 255]);
  });

  it("work on a page whose group blends in CMYK", async () => {
    const file = await colorPdf([0], (page, { context }) =>
      page.node.set(PDFName.of("Group"), context.obj({ S: "Transparency", CS: "DeviceCMYK" })));
    const blob = (await runOperation(invert, { file, outputName })).output.files[0].blob;
    for (const render of [popplerRender, pdfJsRender]) expect(pixel((await render(blob))[0], 30, 30)).toEqual([0, 255, 255]);
  });

  it("warn that notes and form fields keep their colours, and that a signature ends", async () => {
    const file = await colorPdf([0], (page, { catalog, context }) => {
      page.node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Highlight", Rect: [0, 100, 50, 150] })));
      const field = context.register(context.obj({ FT: "Sig", T: PDFHexString.fromText("s"), V: { Type: "Sig" } }));
      catalog.set(PDFName.of("AcroForm"), context.obj({ Fields: [field], SigFlags: 3 }));
    });
    const { output } = await runOperation(grayscale, { file, outputName });
    expect(output.warnings).toEqual([
      { key: "page-colors.annotations-kept", params: { pages: "1" } },
      { key: "page-colors.signature-invalid" },
    ]);
  });
});
