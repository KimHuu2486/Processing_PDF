// @vitest-environment node
import "../../test/canvas";

import { degrees, PDFDocument, rgb } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readDataOutput } from "../../pdf/jobData";
import { embedTextFont } from "../../pdf/textFont";
import { inputFile, runOperation } from "../../test/operation";
import findBlankPages from "./find-blank-pages.op";
import type { BlankPageReport } from "./findBlankPages";

async function find(threshold: number | undefined, ...draw: ((page: ReturnType<PDFDocument["addPage"]>, font: Awaited<ReturnType<typeof embedTextFont>>) => void)[]) {
  const document = await PDFDocument.create();
  const font = await embedTextFont(document);
  draw.forEach((each) => each(document.addPage([595, 842]), font));
  const { output } = await runOperation(findBlankPages, { file: inputFile(await document.save()), threshold });
  return readDataOutput<BlankPageReport>(output);
}

const blank = () => {};

describe("find-blank-pages operation", () => {
  it("finds empty pages, also turned or cropped ones", async () => {
    const report = await find(undefined,
      (page, font) => font.drawText(page, "Có chữ", { x: 50, y: 700, size: 12 }),
      blank,
      (page) => page.setRotation(degrees(90)),
      (page) => {
        page.drawRectangle({ x: 0, y: 0, width: 50, height: 50 });
        page.setCropBox(100, 100, 300, 300);
      });
    expect(report.blank).toEqual([1, 2, 3]);
    expect(report.ink).toHaveLength(4);
  });

  it("does not suggest a page that holds one small digit or a thin line", async () => {
    const { blank: found } = await find(undefined,
      (page, font) => font.drawText(page, "1", { x: 297, y: 24, size: 9 }),
      (page) => page.drawLine({ start: { x: 50, y: 400 }, end: { x: 150, y: 400 }, thickness: 0.25 }));
    expect(found).toEqual([]);
  });

  it("ignores the tint and noise of scanned paper", async () => {
    const { blank: found } = await find(undefined, (page) => {
      page.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: rgb(0.96, 0.95, 0.9) });
      for (let x = 0; x < 590; x += 10) page.drawRectangle({ x, y: x, width: 5, height: 5, color: rgb(0.92, 0.92, 0.88) });
    });
    expect(found).toEqual([0]);
  });

  it("does not take a dark page for a blank one", async () => {
    expect((await find(undefined, (page) => page.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: rgb(0.1, 0.1, 0.3) }))).blank).toEqual([]);
  });

  it("measures ink as a share of the page, so a higher threshold accepts specks", async () => {
    const speck = (page: ReturnType<PDFDocument["addPage"]>) => page.drawRectangle({ x: 100, y: 100, width: 59.5, height: 84.2 });
    const strict = await find(0.005, speck);
    expect(strict.ink[0]).toBeCloseTo(0.01, 3);
    expect(strict.blank).toEqual([]);
    expect((await find(0.02, speck)).blank).toEqual([0]);
  });

  it.each([-0.1, 1.1, Number.NaN])("rejects the threshold %d", async (threshold) => {
    await expect(find(threshold, blank)).rejects.toMatchObject({ code: "invalid-input" });
  });
});
