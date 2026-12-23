// @vitest-environment node
import { canvases, livePixels } from "../../test/canvas";

import { degrees, PDFDocument, rgb } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readDataOutput } from "../../pdf/jobData";
import { embedTextFont } from "../../pdf/textFont";
import { decodeImage, pixel } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import compare from "./compare.op";
import type { CompareInput, ComparisonReport } from "./operation";

type Draw = (page: ReturnType<PDFDocument["addPage"]>, font: Awaited<ReturnType<typeof embedTextFont>>) => void;

async function pdf(name: string, ...pages: Draw[]) {
  const document = await PDFDocument.create();
  const font = await embedTextFont(document);
  pages.forEach((draw) => draw(document.addPage([300, 200]), font));
  return inputFile(await document.save(), name);
}

async function run(before: Draw[], after: Draw[], options: Partial<CompareInput> = {}) {
  const { output } = await runOperation(compare, {
    before: await pdf("cũ.pdf", ...before),
    after: await pdf("mới.pdf", ...after),
    ...options,
  });
  return { output, report: await readDataOutput<ComparisonReport>(output) };
}

const text = (value: string, y = 150): Draw => (page, font) => font.drawText(page, value, { x: 20, y, size: 14 });
const box = (x: number, gray = 0): Draw => (page) =>
  page.drawRectangle({ x, y: 40, width: 30, height: 20, color: rgb(gray, gray, gray) });
const both = (...draws: Draw[]): Draw => (page, font) => draws.forEach((draw) => draw(page, font));

describe("compare operation", () => {
  it("finds no difference between equal files, every time", async () => {
    const pages = [both(text("Hợp đồng số 1"), box(50)), text("Trang hai")];
    const first = await run(pages, pages);
    expect(first.report.pages).toEqual([
      { status: "same", text: [], regions: [], changedShare: 0 },
      { status: "same", text: [], regions: [], changedShare: 0 },
    ]);
    expect(first.output.files).toHaveLength(1);
    expect((await run(pages, pages)).report).toEqual(first.report);
  });

  it("lists replaced words in reading order", async () => {
    const { report } = await run([text("Giá trị là 100 triệu đồng")], [text("Giá trị là 250 triệu đồng chẵn")]);
    expect(report.pages[0].status).toBe("changed");
    expect(report.pages[0].text).toEqual([
      { kind: "same", text: "Giá trị là" },
      { kind: "removed", text: "100" },
      { kind: "added", text: "250" },
      { kind: "same", text: "triệu đồng" },
      { kind: "added", text: "chẵn" },
    ]);
  });

  it("frames what looks different, in points from the top left of the displayed page", async () => {
    const { report, output } = await run([box(50)], [both(box(50), box(200))]);
    const [{ regions, text: words, changedShare }] = report.pages;
    expect(words).toEqual([]);
    expect(regions).toHaveLength(1);
    const [{ x, y, width, height }] = regions;
    // The new box covers x 200 to 230 and, from the top, y 140 to 160.
    expect([x, y, x + width, y + height].map(Math.round)).toEqual([
      expect.toSatisfy((value: number) => value > 190 && value <= 200),
      expect.toSatisfy((value: number) => value > 130 && value <= 140),
      expect.toSatisfy((value: number) => value >= 230 && value < 240),
      expect.toSatisfy((value: number) => value >= 160 && value < 170),
    ]);
    expect(changedShare).toBeCloseTo((30 * 20) / (300 * 200), 2);

    expect(output.files[1]).toMatchObject({ name: "mới_diff-1.png", mimeType: "image/png" });
    const image = await decodeImage(output.files[1].blob);
    const scale = image.width / 300;
    const [red, green] = pixel(image, 215 * scale, 150 * scale);
    expect(red - green).toBeGreaterThan(100);
    const kept = pixel(image, 65 * scale, 150 * scale);
    expect(kept[0]).toBe(kept[1]);
  });

  it("ignores shades within the tolerance", async () => {
    expect((await run([box(50, 0.5)], [box(50, 0.54)], { tolerance: 20 })).report.pages[0].status).toBe("same");
    expect((await run([box(50, 0.5)], [box(50, 0.54)], { tolerance: 5 })).report.pages[0].status).toBe("changed");
  });

  it("reports pages that only one file has", async () => {
    const { report } = await run([text("A")], [text("A"), text("Trang thêm")]);
    expect(report).toMatchObject({ beforePages: 1, afterPages: 2 });
    expect(report.pages.map(({ status }) => status)).toEqual(["same", "added"]);
    expect(report.pages[1].text).toEqual([{ kind: "added", text: "Trang thêm" }]);
    expect((await run([text("A"), text("B")], [text("A")])).report.pages[1]).toMatchObject({ status: "removed" });
  });

  it("compares pages of different size and rotation as they are displayed", async () => {
    const { report } = await run([box(50)], [(page) => { page.setRotation(degrees(90)); }]);
    expect(report.pages[0]).toMatchObject({ status: "changed", sizeChanged: true });
  });

  it("compares long texts without comparing every pair of words", async () => {
    const lines = (change: string): Draw => (page, font) => {
      for (let line = 0; line < 120; line += 1) {
        font.drawText(page, Array.from({ length: 40 }, (_, word) => (line === 60 && word === 5 ? change : `w${line}-${word}`)).join(" "), { x: 2, y: 198 - line * 1.6, size: 1 });
      }
    };
    const { report } = await run([lines("cũ")], [lines("mới")]);
    expect(report.pages[0].text.filter(({ kind }) => kind !== "same")).toEqual([
      { kind: "removed", text: "cũ" }, { kind: "added", text: "mới" },
    ]);
  });

  it("releases every canvas", async () => {
    canvases.splice(0);
    await run([box(50), box(60)], [box(90), box(60), box(1)]);
    expect(canvases.length).toBeGreaterThan(3);
    expect(livePixels()).toBe(0);
  });

  it.each([{ tolerance: -1 }, { tolerance: 256 }, { dpi: 5 }])("rejects %j", async (invalid) => {
    await expect(run([box(1)], [box(1)], invalid)).rejects.toMatchObject({ code: "invalid-input" });
  });
});
