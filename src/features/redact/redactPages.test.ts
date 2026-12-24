// @vitest-environment node
import { canvases, livePixels } from "../../test/canvas";

import { degrees, PDFDocument, PDFName, PDFNumber, PDFString, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it, vi } from "vitest";

import * as rasterPage from "../../pdf/rasterPage";
import type { PageRotation } from "../../pdf/types";
import { decodeImage, pixel, popplerRender, popplerText, runNative, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import { outputBytes, wordsOf } from "../../test/pdfTools";
import type { RedactArea, RedactInput } from "./operation";
import redact from "./redact.op";

const run = async (document: PDFDocument, areas: RedactArea[], input: Partial<RedactInput> = {}) => {
  const file = inputFile(await document.save({ updateFieldAppearances: false }));
  const { output } = await runOperation(redact, { file, areas, dpi: 144, outputName: "che.pdf", ...input });
  return { bytes: await outputBytes(output), warnings: output.warnings ?? [] };
};
const isGreen = ([r, g, b]: number[]) => g > 90 && r < 90 && b < 90;

function photo(width: number, height: number): Uint8Array {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#00aa00";
  context.fillRect(0, 0, width / 2, height);
  return new Uint8Array(canvas.toBuffer("image/png"));
}

describe.skipIf(withoutNativeTools)("redacted pages", () => {
  it.each<[PageRotation, number]>([[0, 1], [90, 1], [180, 1], [270, 1], [90, 2]])(
    "finds the marked place on a cropped page turned by %i with unit %i",
    async (rotation, unit) => {
      const document = await PDFDocument.create();
      const page = document.addPage([400, 500]);
      page.setMediaBox(20, 30, 400, 500);
      page.setCropBox(60, 80, 300, 260);
      page.setRotation(degrees(rotation));
      if (unit > 1) page.node.set(PDFName.of("UserUnit"), PDFNumber.of(unit));
      page.drawRectangle({ x: 150, y: 150, width: 40, height: 20, color: rgb(0, 0.7, 0) });
      page.drawRectangle({ x: 250, y: 300, width: 20, height: 20, color: rgb(0.8, 0, 0) });
      const [before] = await popplerRender(await document.save(), 72);
      // Poppler ignores the unit, so its picture gives the place in unscaled points.
      const found: [number, number][] = [];
      for (let y = 0; y < before.height; y += 1) for (let x = 0; x < before.width; x += 1) if (isGreen(pixel(before, x, y))) found.push([x, y]);
      const [xs, ys] = [found.map(([x]) => x), found.map(([, y]) => y)];
      const [left, top] = [Math.min(...xs), Math.min(...ys)];
      const area = { pageIndex: 0, x: left * unit, y: top * unit, width: (Math.max(...xs) + 1 - left) * unit, height: (Math.max(...ys) + 1 - top) * unit };
      const { bytes } = await run(document, [area]);
      const [after] = await popplerRender(bytes, 72);
      expect([after.width, after.height]).toEqual([before.width * unit, before.height * unit]);
      let [green, red] = [0, 0];
      for (let y = 0; y < after.height; y += 1) {
        for (let x = 0; x < after.width; x += 1) {
          const [r, g, b] = pixel(after, x, y);
          if (g > r + 25 && g > b + 25) green += 1;
          if (r > 150 && g < 60) red += 1;
        }
      }
      expect(green).toBe(0);
      expect(red).toBeGreaterThan(300 * unit * unit);
    },
  );

  it("rounds outwards and removes a letter that is only half covered from the text", async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    document.addPage([200, 200]).drawText("WWWW", { x: 50, y: 100, size: 40, font });
    const area = { pageIndex: 0, x: 60.3, y: 50.7, width: 30.1, height: 60.2 };
    const { bytes } = await run(document, [area]);
    expect((await popplerText(bytes)).join("").trim()).toBe("");
    const { outputs } = await runNative(bytes, "pdfimages", "-png", "$file", "$dir/image");
    const image = await decodeImage(outputs.values().next().value!);
    const scale = image.width / 200;
    for (let y = Math.floor(50.7 * scale); y < Math.ceil(110.9 * scale); y += 1) {
      for (let x = Math.floor(60.3 * scale); x < Math.ceil(90.4 * scale); x += 1) expect(pixel(image, x, y)).toEqual([0, 0, 0]);
    }
    expect(pixel(image, 55 * scale, 55 * scale)).toEqual([255, 255, 255]);
  });

  it("does not keep the picture, nor its hidden half on the other page of a split sheet", async () => {
    const document = await PDFDocument.create();
    const image = await document.embedPng(photo(400, 200));
    // One scanned sheet shown as two pages.
    for (const x of [0, 200]) {
      const page = document.addPage([400, 200]);
      page.drawImage(image, { x: 0, y: 0, width: 400, height: 200 });
      page.setCropBox(x, 0, 200, 200);
    }
    document.addPage([200, 200]).drawText("Trang ba", { x: 20, y: 100, size: 12 });
    const { bytes, warnings } = await run(document, [{ pageIndex: 0, x: 0, y: 0, width: 200, height: 200 }]);
    expect(warnings).toContainEqual({ key: "redact.warning.linked-pages", params: { pages: "2" } });
    expect(warnings).toContainEqual({ key: "redact.warning.no-text", params: { pages: "1" } });
    const { outputs } = await runNative(bytes, "pdfimages", "-png", "$file", "$dir/image");
    expect(outputs.size).toBe(2);
    for (const data of outputs.values()) {
      const raster = await decodeImage(data);
      for (let x = 0; x < raster.width; x += 7) expect(isGreen(pixel(raster, x, raster.height / 2))).toBe(false);
    }
    expect((await popplerText(bytes))[2]).toContain("Trang ba");
  });

  it("does not leave the text of a split sheet beyond the edge of the other page", async () => {
    const document = await PDFDocument.create();
    for (const x of [0, 200]) {
      const page = document.addPage([400, 200]);
      page.drawText("Bimat Trai", { x: 20, y: 100, size: 14 });
      page.drawText("Ben Phai", { x: 220, y: 100, size: 14 });
      page.setCropBox(x, 0, 200, 200);
    }
    const { bytes } = await run(document, [{ pageIndex: 0, x: 10, y: 80, width: 150, height: 30 }]);
    expect((await runNative(bytes, "pdftotext", "$file", "-")).stdout).not.toContain("Bimat");
    const [, second] = await popplerRender(bytes);
    expect([second.width, second.height]).toEqual([200, 200]);
  });

  it("keeps a logo that every page shows in full", async () => {
    const document = await PDFDocument.create();
    const image = await document.embedPng(photo(40, 20));
    for (let index = 0; index < 3; index += 1) {
      const page = document.addPage([200, 200]);
      page.drawImage(image, { x: 20, y: 160, width: 40, height: 20 });
      page.drawText(`Noi dung ${index}`, { x: 20, y: 100, size: 12 });
    }
    const { bytes, warnings } = await run(document, [{ pageIndex: 0, x: 10, y: 10, width: 180, height: 180 }]);
    expect(warnings.map(({ key }) => key)).not.toContain("redact.warning.linked-pages");
    expect((await wordsOf(bytes, 2)).map(({ text }) => text)).toEqual(["Noi", "dung", "1"]);
  });

  it("turns a page into an image if its content repeats the text for copying", async () => {
    const document = await PDFDocument.create();
    document.addPage([200, 200]).drawText("Mat ma 98765", { x: 20, y: 100, size: 12 });
    const other = document.addPage([200, 200]);
    other.drawText("Khac", { x: 20, y: 100, size: 12 });
    other.node.normalizedEntries().Contents!.push(document.context.register(document.context.stream("/Span <</ActualText (Mat ma 98765)>> BDC EMC")));
    other.node.normalizedEntries().Resources.set(PDFName.of("Properties"), document.context.obj({ M: { Alt: PDFString.of("98765") } }));
    const { bytes, warnings } = await run(document, [{ pageIndex: 0, x: 10, y: 80, width: 150, height: 30 }]);
    expect(warnings).toContainEqual({ key: "redact.warning.linked-pages", params: { pages: "2" } });
    expect((await runNative(bytes, "qpdf", "--qdf", "--object-streams=disable", "$file", "-")).stdout).not.toContain("98765");
  });

  it("returns no file if the picture still shows the marked place", async () => {
    const document = await PDFDocument.create();
    document.addPage([200, 200]).drawText("Mat", { x: 20, y: 100, size: 12 });
    const original = rasterPage.renderCovered;
    const spy = vi.spyOn(rasterPage, "renderCovered").mockImplementation((reader, index, _boxes, scale) => original(reader, index, [], scale));
    await expect(run(document, [{ pageIndex: 0, x: 10, y: 80, width: 50, height: 30 }])).rejects.toMatchObject({
      code: "internal", info: { message: { key: "redact.error.check" } },
    });
    spy.mockRestore();
  });

  it("releases every canvas", async () => {
    canvases.splice(0);
    const document = await PDFDocument.create();
    document.addPage([200, 200]);
    await run(document, [{ pageIndex: 0, x: 10, y: 80, width: 50, height: 30 }]);
    expect(canvases.length).toBeGreaterThan(1);
    expect(livePixels()).toBe(0);
  });
});
