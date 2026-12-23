// @vitest-environment node
import "../../test/canvas";

import { degrees, PDFDocument, PDFFont, StandardFonts } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { withPdfReader } from "../../pdf/render";
import { embedTextFont } from "../../pdf/textFont";
import { inputFile } from "../../test/operation";
import { findText } from "./findText";

const SIZE = 14;

async function setup(draw: (document: PDFDocument, font: PDFFont) => void | Promise<void>, query: string) {
  const document = await PDFDocument.create({ updateMetadata: false });
  const font = await document.embedFont(StandardFonts.Helvetica);
  await draw(document, font);
  const boxes = await withPdfReader(inputFile(await document.save()), (reader) =>
    reader.withPage(0, (page) => findText(page, query, (text) => font.widthOfTextAtSize(text, SIZE))));
  return { font, boxes };
}

describe("findText", () => {
  it("covers every place of the text, whatever its case, and little more", async () => {
    const line = "Call Alice Wong or alice wong today";
    const { font, boxes } = await setup((document, font) => {
      document.addPage([400, 300]).drawText(line, { x: 20, y: 200, size: SIZE, font });
    }, "Alice Wong");
    expect(boxes).toHaveLength(2);
    ["Call ", "Call Alice Wong or "].forEach((before, index) => {
      const left = 20 + font.widthOfTextAtSize(before, SIZE);
      const right = left + font.widthOfTextAtSize(index ? "alice wong" : "Alice Wong", SIZE);
      const box = boxes[index];
      expect(box.x).toBeLessThanOrEqual(left);
      expect(box.x).toBeGreaterThan(left - 6);
      expect(box.x + box.width).toBeGreaterThanOrEqual(right);
      expect(box.x + box.width).toBeLessThan(right + 6);
      // The baseline is 100 points below the top.
      expect(box.y).toBeLessThan(100 - 0.75 * SIZE);
      expect(box.y + box.height).toBeGreaterThan(100 + 0.2 * SIZE);
    });
  });

  it("finds text that the page stores in pieces or with other spaces", async () => {
    const { boxes } = await setup((document, font) => {
      const page = document.addPage([400, 300]);
      page.drawText("0912", { x: 20, y: 200, size: SIZE, font });
      page.drawText("345 678", { x: 60, y: 200, size: SIZE, font });
    }, "0912345678");
    expect(boxes).toHaveLength(1);
    expect(boxes[0].x).toBeLessThanOrEqual(20);
    expect(boxes[0].x + boxes[0].width).toBeGreaterThan(60 + 40);
  });

  it("does not join short words that only touch by chance", async () => {
    const { boxes } = await setup((document, font) => {
      document.addPage([400, 300]).drawText("cat in", { x: 20, y: 200, size: SIZE, font });
    }, "tin");
    expect(boxes).toEqual([]);
  });

  it("marks each line of a text that goes on in the next line", async () => {
    const { boxes } = await setup((document, font) => {
      const page = document.addPage([400, 300]);
      page.drawText("Report on Alice", { x: 20, y: 200, size: SIZE, font });
      page.drawText("Wong and others", { x: 20, y: 180, size: SIZE, font });
    }, "alice wong");
    expect(boxes).toHaveLength(2);
    expect(boxes[0].y + boxes[0].height / 2).toBeLessThan(boxes[1].y + boxes[1].height / 2 - 10);
  });

  it("tells accents apart but not the ways to store them", async () => {
    const draw = async (document: PDFDocument) => {
      const font = await embedTextFont(document);
      font.drawText(document.addPage([400, 300]), "Trần Thị Bình", { x: 20, y: 200, size: SIZE });
    };
    expect((await setup(draw, "TRẦN THỊ".normalize("NFD"))).boxes).toHaveLength(1);
    expect((await setup(draw, "Tran Thi")).boxes).toHaveLength(0);
    expect((await setup(draw, "Th")).boxes).toHaveLength(1);
    expect((await setup(draw, "Thi")).boxes).toHaveLength(0);
  });

  it("returns places on the page as displayed", async () => {
    const { boxes } = await setup((document, font) => {
      const page = document.addPage([400, 300]);
      page.setRotation(degrees(90));
      page.drawText("Alice", { x: 20, y: 200, size: SIZE, font });
    }, "Alice");
    // Turned clockwise, the text runs down: 200 from the left, 20 from the top.
    expect(boxes).toHaveLength(1);
    expect(boxes[0].height).toBeGreaterThan(boxes[0].width);
    expect(boxes[0].x).toBeGreaterThan(190);
    expect(boxes[0].x + boxes[0].width).toBeLessThan(220);
    expect(boxes[0].y).toBeGreaterThan(10);
  });

  it("finds nothing for an empty text", async () => {
    const { boxes } = await setup((document) => void document.addPage(), " ");
    expect(boxes).toEqual([]);
  });
});
