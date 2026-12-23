// @vitest-environment node
import { canvases, livePixels } from "../test/canvas";

import { degrees, PDFDocument, rgb } from "@cantoo/pdf-lib";
import { beforeEach, describe, expect, it } from "vitest";

import { inputFile } from "../test/operation";
import { OWNER_PASSWORD_PDF } from "../test/pdfFixtures";
import { MAX_CANVAS_SIDE, withPdfReader } from "./render";

const read = (canvas: OffscreenCanvas, x: number, y: number) =>
  [...canvas.getContext("2d")!.getImageData(x, y, 1, 1).data.slice(0, 3)];

/** Red square in the lower left corner of a CropBox that does not start at 0,0. */
async function cornerPdf(rotation: number) {
  const document = await PDFDocument.create();
  const page = document.addPage([400, 500]);
  page.setMediaBox(-50, 30, 400, 500);
  page.setCropBox(10, 60, 100, 200);
  page.setRotation(degrees(rotation));
  page.drawRectangle({ x: 10, y: 60, width: 20, height: 20, color: rgb(1, 0, 0) });
  return inputFile(await document.save());
}

describe("withPdfReader", () => {
  beforeEach(() => void canvases.splice(0));

  it.each([
    [0, [100, 200], [10, 190]],
    [90, [200, 100], [10, 10]],
    [180, [100, 200], [90, 10]],
    [270, [200, 100], [190, 90]],
  ])("renders the visible box at rotation %i", async (rotation, [width, height], [x, y]) => {
    await withPdfReader(await cornerPdf(rotation), async (reader) => {
      expect(await reader.pageSize(0)).toEqual({ width, height });
      await reader.render(0, { scale: 2 }, async (canvas) => {
        expect([canvas.width, canvas.height]).toEqual([width * 2, height * 2]);
        expect(read(canvas, x * 2, y * 2)).toEqual([255, 0, 0]);
        expect(read(canvas, width, height)).toEqual([255, 255, 255]);
      });
    });
  });

  it("keeps an empty page transparent when asked to", async () => {
    await withPdfReader(await cornerPdf(0), (reader) =>
      reader.render(0, { scale: 1, transparent: true }, async (canvas) => {
        expect(canvas.getContext("2d")!.getImageData(50, 50, 1, 1).data[3]).toBe(0);
      }));
  });

  it("lowers the scale of a page that no canvas can hold, and says so", async () => {
    const document = await PDFDocument.create();
    document.addPage([14_400, 20]);
    await withPdfReader(inputFile(await document.save()), (reader) =>
      reader.render(0, { scale: 4 }, async (canvas, { scale }) => {
        expect(canvas.width).toBe(MAX_CANVAS_SIDE);
        expect(scale).toBeCloseTo(MAX_CANVAS_SIDE / 14_400);
      }));
  });

  it("holds one page at a time over 200 pages and releases every canvas", async () => {
    const document = await PDFDocument.create();
    for (let index = 0; index < 200; index += 1) {
      document.addPage([200, 200]).drawRectangle({ x: 50, y: 50, width: index / 2, height: 9 });
    }
    let peak = 0;
    await withPdfReader(inputFile(await document.save()), async (reader) => {
      for (let index = 0; index < reader.pageCount; index += 1) {
        await reader.render(index, { scale: 1 }, async () => {
          peak = Math.max(peak, livePixels());
        });
      }
    });
    expect(canvases.length).toBeGreaterThanOrEqual(200);
    expect(peak).toBe(200 * 200);
    expect(livePixels()).toBe(0);
  }, 30_000);

  it("releases the canvas and the document when a page fails", async () => {
    await expect(
      withPdfReader(await cornerPdf(0), (reader) =>
        reader.render(0, { scale: 1 }, async () => {
          throw new Error("stop");
        })),
    ).rejects.toThrow("stop");
    expect(livePixels()).toBe(0);
  });

  it("opens a file that only restricts editing", async () => {
    await withPdfReader(inputFile(OWNER_PASSWORD_PDF), async (reader) => expect(reader.pageCount).toBe(1));
  });

  it("names a file that is not a PDF", async () => {
    await expect(withPdfReader(inputFile("nothing", "a.pdf"), async () => {})).rejects.toMatchObject({
      info: { code: "corrupt-pdf", file: "a.pdf" },
    });
  });
});
