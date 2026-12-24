// @vitest-environment node
import { readFileSync } from "node:fs";

import { PDFDocument } from "@cantoo/pdf-lib";
import { type Canvas, createCanvas, GlobalFonts } from "@napi-rs/canvas";
import type { PDFPageProxy } from "pdfjs-dist";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";

import { embedTextFont } from "./textFont";

const FONT_FILE = "src/pdf/fonts/BeVietnamPro-Regular.ttf";
const LINES = [
  "0123456789 (2026) 1/2",
  "aàảãáạ ăằẳẵắặ âầẩẫấậ đ",
  "eèẻẽéẹ êềểễếệ iìỉĩíị",
  "oòỏõóọ ôồổỗốộ ơờởỡớợ",
  "uùủũúụ ưừửữứự yỳỷỹýỵ",
  "AÀẢÃÁẠ ĂẰẲẴẮẶ ÂẦẨẪẤẬ Đ",
  "EÈẺẼÉẸ ÊỀỂỄẾỆ IÌỈĨÍỊ",
  "OÒỎÕÓỌ ÔỒỔỖỐỘ ƠỜỞỠỚỢ",
  "UÙỦŨÚỤ ƯỪỬỮỨỰ YỲỶỸÝỴ",
];
const WIDTH = 900;
const LINE_HEIGHT = 70;
const HEIGHT = LINE_HEIGHT * (LINES.length + 1);
const SIZE = 40;
/** Large enough that outline hinting is negligible. */
const SCALE = 3;

async function makePdf(lines: readonly string[]): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const page = document.addPage([WIDTH, HEIGHT]);
  const font = await embedTextFont(document);
  lines.forEach((line, index) => {
    font.drawText(page, line, { x: 20, y: HEIGHT - LINE_HEIGHT * (index + 1), size: SIZE });
  });
  return document.save();
}

async function open<T>(bytes: Uint8Array, read: (page: PDFPageProxy) => Promise<T>): Promise<T> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    return await read(await (await task.promise).getPage(1));
  } finally {
    await task.destroy();
  }
}

function renderPdf(bytes: Uint8Array): Promise<Canvas> {
  return open(bytes, async (page) => {
    const canvas = createCanvas(WIDTH * SCALE, HEIGHT * SCALE);
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      viewport: page.getViewport({ scale: SCALE }),
    }).promise;
    return canvas;
  });
}

/** Draws the lines straight from the font file, without any PDF library. */
function renderReference(lines: readonly string[]): Canvas {
  const canvas = createCanvas(WIDTH * SCALE, HEIGHT * SCALE);
  const context = canvas.getContext("2d");
  context.scale(SCALE, SCALE);
  context.fillStyle = "white";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = "black";
  context.font = `${SIZE}px Reference`;
  context.fontKerning = "none";
  lines.forEach((line, index) => context.fillText(line, 20, LINE_HEIGHT * (index + 1)));
  return canvas;
}

/**
 * Counts pixels in the middle of a 5 x 5 block that differs completely. Outlines
 * may differ by a pixel or two; a wrong, moved or missing mark leaves a block.
 */
function solidDifferences(a: Canvas, b: Canvas, line: number): number {
  const [width, height] = [WIDTH * SCALE, LINE_HEIGHT * SCALE];
  const read = (canvas: Canvas) =>
    canvas.getContext("2d").getImageData(0, SCALE * (LINE_HEIGHT * line + 20), width, height).data;
  const [left, right] = [read(a), read(b)];
  expect(left.some((value) => value < 128), "the line is not empty").toBe(true);
  const differs = (x: number, y: number) => {
    const index = 4 * (y * width + x);
    return Math.abs(left[index] - right[index]) > 100;
  };
  let count = 0;
  for (let y = 2; y < height - 2; y += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      if (!differs(x, y)) continue;
      let solid = true;
      for (let offset = 0; solid && offset < 25; offset += 1) {
        solid = differs(x - 2 + (offset % 5), y - 2 + Math.floor(offset / 5));
      }
      if (solid) count += 1;
    }
  }
  return count;
}

describe("embedTextFont", () => {
  beforeAll(() => {
    expect(GlobalFonts.register(readFileSync(FONT_FILE), "Reference")).toBeTruthy();
  });

  it("draws digits and every Vietnamese letter as the font file does", async () => {
    const [actual, expected] = [await renderPdf(await makePdf(LINES)), renderReference(LINES)];
    LINES.forEach((line, index) => {
      expect(solidDifferences(actual, expected, index), line).toBe(0);
    });
  });

  it("draws decomposed input like composed input and keeps it extractable", async () => {
    const decomposed = await makePdf(LINES.map((line) => line.normalize("NFD")));
    const [actual, expected] = [await renderPdf(decomposed), renderReference(LINES)];
    LINES.forEach((line, index) => {
      expect(solidDifferences(actual, expected, index), line).toBe(0);
    });
    const text = await open(decomposed, async (page) =>
      (await page.getTextContent({ disableNormalization: true })).items.map((item) => ("str" in item ? item.str : "")).join(" "));
    expect(text).toContain("0123456789");
    expect(text).toContain("ƯỪỬỮỨỰ");
  });

  it("measures what it draws, whatever the form of the input", async () => {
    const font = await embedTextFont(await PDFDocument.create());
    expect(font.widthOfText("Tiếng Việt".normalize("NFD"), 12)).toBeCloseTo(font.widthOfText("Tiếng Việt", 12));
    expect(font.widthOfText("Tiếng Việt", 24)).toBeCloseTo(2 * font.widthOfText("Tiếng Việt", 12));
  });

  it("stores only the glyphs in use", async () => {
    expect((await makePdf(["Trang 1"])).length).toBeLessThan(readFileSync(FONT_FILE).length / 5);
  });
});
