// @vitest-environment node
import "../../test/canvas";

import { degrees, PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { embedTextFont } from "../../pdf/textFont";
import { popplerText, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import type { PdfToTextInput } from "./operation";
import pdfToText from "./pdf-to-text.op";

type Draw = (font: Awaited<ReturnType<typeof embedTextFont>>, page: ReturnType<PDFDocument["addPage"]>) => void;

async function pdf(...pages: Draw[]) {
  const document = await PDFDocument.create();
  const font = await embedTextFont(document);
  for (const draw of pages) draw(font, document.addPage([400, 400]));
  return inputFile(await document.save(), "Báo cáo.pdf");
}

async function extract(input: Omit<PdfToTextInput, "pageSeparator"> & Partial<PdfToTextInput>) {
  const { output } = await runOperation(pdfToText, { pageSeparator: "form-feed", ...input });
  return { ...output, text: await output.files[0].blob.text() };
}

describe("pdf-to-text operation", () => {
  it("orders text by baseline, not by the order in the file", async () => {
    const file = await pdf((font, page) => {
      font.drawText(page, "Dòng cuối", { x: 40, y: 100, size: 12 });
      font.drawText(page, "phải", { x: 200, y: 300.8, size: 12 });
      font.drawText(page, "Tiếng Việt: ưỡ ặ đ", { x: 40, y: 300, size: 12 });
      font.drawText(page, "Dòng hai", { x: 40, y: 284, size: 12 });
    });
    const { text, files } = await extract({ file });
    expect(text).toBe("Tiếng Việt: ưỡ ặ đ phải\nDòng hai\n\nDòng cuối\n");
    expect(files[0]).toMatchObject({ name: "Báo cáo.txt", mimeType: "text/plain;charset=utf-8" });
  });

  it.each([0, 90, 180, 270])("reads a page turned by %i degrees as it is displayed", async (rotation) => {
    const file = await pdf((font, page) => {
      page.setMediaBox(-100, 50, 400, 300);
      page.setRotation(degrees(rotation));
      // Upright and top to bottom once the page is turned.
      const [dx, dy] = { 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0] }[rotation]!;
      [2, 0, 1].forEach((line) =>
        font.drawText(page, `Dòng ${line}`, { x: 100 + dx * 20 * line, y: 200 + dy * 20 * line, size: 12, rotate: degrees(rotation) }));
    });
    expect((await extract({ file })).text).toBe("Dòng 0\nDòng 1\nDòng 2\n");
  });

  it("reads sideways text after the upright text", async () => {
    const file = await pdf((font, page) => {
      font.drawText(page, "Ghi chú bên lề", { x: 20, y: 100, size: 12, rotate: degrees(90) });
      font.drawText(page, "Một", { x: 60, y: 300, size: 12 });
      font.drawText(page, "Hai", { x: 60, y: 285, size: 12 });
    });
    expect((await extract({ file })).text).toBe("Một\nHai\n\nGhi chú bên lề\n");
  });

  it.skipIf(withoutNativeTools)("finds the same words as poppler", async () => {
    const words = "Cộng hòa xã hội chủ nghĩa Việt Nam Độc lập Tự do Hạnh phúc".split(" ");
    const file = await pdf((font, page) =>
      words.forEach((word, index) => font.drawText(page, word, { x: 40 + 70 * (index % 4), y: 340 - 18 * Math.floor(index / 4), size: 11 })));
    const { text } = await extract({ file });
    const [expected] = await popplerText(file.blob, "-layout");
    expect(text.trim().split(/\s+/)).toEqual(expected.trim().split(/\s+/));
  });

  it.each([["form-feed", "A\n\fC\n"], ["blank-line", "A\n\nC\n"], ["rule", "--- 1 ---\nA\n\n--- 3 ---\nC\n"]] as const)(
    "separates pages with a %s",
    async (pageSeparator, expected) => {
      const letter = (value: string): Draw => (font, page) => font.drawText(page, value, { x: 9, y: 9, size: 9 });
      const file = await pdf(letter("A"), letter("B"), letter("C"));
      expect((await extract({ file, pageSeparator, pages: [0, 2] })).text).toBe(expected);
    },
  );

  it("leaves out text outside the visible box", async () => {
    const file = await pdf((font, page) => {
      font.drawText(page, "Trong", { x: 120, y: 200, size: 12 });
      font.drawText(page, "Ngoài", { x: 10, y: 200, size: 12 });
      page.setCropBox(100, 100, 200, 200);
    });
    expect((await extract({ file })).text).toBe("Trong\n");
  });

  it("says that a file has no text, and names single pages without it", async () => {
    const text: Draw = (font, page) => font.drawText(page, "A", { x: 9, y: 9, size: 9 });
    await expect(extract({ file: await pdf(() => {}) })).rejects.toMatchObject({
      info: { code: "unsupported-file", file: "Báo cáo.pdf", message: { key: "pdf-to-text.no-text" } },
    });
    expect((await extract({ file: await pdf(text, () => {}, () => {}) })).warnings).toEqual([
      { key: "pdf-to-text.pages-without-text", params: { pages: "2–3" } },
    ]);
  });
});
