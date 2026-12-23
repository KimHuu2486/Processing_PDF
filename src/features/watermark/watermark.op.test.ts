// @vitest-environment node
import { popGraphicsState, pushGraphicsState, rgb, scale } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import type { PageRotation } from "../../pdf/types";
import { runOperation } from "../../test/operation";
import { inspectPdf, outputBytes, renderPage, wordsOf } from "../../test/pdfTools";
import { documentOf, fileOf, plainPages } from "../../test/richPdf";
import { isBlue, isInk, isRed, twoColorImage } from "../../test/images.node";
import type { WatermarkInput } from "./operation";
import watermark from "./watermark.op";

const base = {
  mark: { kind: "text", text: "BẢN NHÁP", fontSize: 30, color: [1, 0, 0] },
  placement: { kind: "single", position: "center", margin: 0 },
  opacity: 1,
  rotation: 0,
  layer: "over",
  outputName: "dau.pdf",
} as const;
const stamp = async (file: WatermarkInput["file"], overrides: Partial<WatermarkInput> = {}) =>
  outputBytes((await runOperation(watermark, { file, ...base, ...overrides })).output);
const center = (box: { left: number; top: number; right: number; bottom: number }) => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];

describe("watermark", () => {
  it.each<PageRotation>([0, 90, 180, 270])("centres upright Vietnamese text on a cropped page rotated by %i", async (rotation) => {
    const document = await documentOf([{ media: [20, 30, 400, 500], crop: [60, 80, 300, 260], rotation }]);
    const bytes = await stamp(await fileOf(document));
    expect((await inspectPdf(bytes)).pages[0]).toContain("BẢN NHÁP");
    const image = await renderPage(bytes);
    const ink = image.boundsOf(isRed)!;
    expect(ink.right - ink.left).toBeGreaterThan(3 * (ink.bottom - ink.top));
    expect(center(ink)[0]).toBeCloseTo(image.width / 2, -1);
    // Capitals are centred; the accents above them reach further up.
    expect(Math.abs(center(ink)[1] - image.height / 2)).toBeLessThan(7);
    const words = await wordsOf(bytes);
    expect(words.find(({ text }) => text === "BẢN")!.left).toBeLessThan(words.find(({ text }) => text === "NHÁP")!.left);
  });

  it("turns counterclockwise by any angle", async () => {
    const image = await renderPage(await stamp(await fileOf(await documentOf(plainPages(1))), { rotation: 90 }));
    const ink = image.boundsOf(isRed)!;
    expect(ink.bottom - ink.top).toBeGreaterThan(3 * (ink.right - ink.left));
    expect(Math.abs(center(ink)[0] - 150)).toBeLessThan(7);
    // Reading upwards, the accents point to the left.
    expect(center(ink)[0]).toBeLessThan(150);
  });

  it("covers the whole page when tiled, with one shared drawing", async () => {
    const file = await fileOf(await documentOf(plainPages(3)));
    const tiled = await stamp(file, { placement: { kind: "tile", gap: 20 }, rotation: 45 });
    const image = await renderPage(tiled, 2);
    for (const [x, y] of [[0, 0], [200, 0], [0, 300], [200, 300]]) {
      let found = false;
      for (let dx = 0; dx < 100; dx += 1) for (let dy = 0; dy < 100; dy += 1) found ||= isRed(image.at(x + dx, y + dy));
      expect(found, `${x},${y}`).toBe(true);
    }
    expect(tiled.length).toBeLessThan((await stamp(file)).length + 4000);
  });

  it("applies opacity, over or under the content", async () => {
    const document = await documentOf(plainPages(1));
    document.getPage(0).drawRectangle({ x: 100, y: 0, width: 50, height: 400, color: rgb(0, 1, 0) });
    const file = await fileOf(document);
    const mark = { kind: "image", image: twoColorImage(40, 40), width: 1 } as const;
    const over = await renderPage(await stamp(file, { mark, opacity: 0.5 }));
    expect(over.at(20, 200)).toEqual([255, 127, 127].map((value) => expect.closeTo(value, -1)));
    expect(over.at(120, 200)).toEqual([127, 127, 0].map((value) => expect.closeTo(value, -1)));
    const under = await renderPage(await stamp(file, { mark, layer: "under" }));
    expect(under.at(120, 200)).toEqual([0, 255, 0]);
    expect(isRed(under.at(20, 200))).toBe(true);
    expect(isBlue(under.at(280, 200))).toBe(true);
  });

  it("puts a logo in a corner of each page size", async () => {
    const document = await documentOf([{ media: [0, 0, 200, 400] }, { media: [0, 0, 800, 200], rotation: 90 }]);
    const bytes = await stamp(await fileOf(document), {
      mark: { kind: "image", image: twoColorImage(20, 10, "jpeg"), width: 0.25 },
      placement: { kind: "single", position: "top-right", margin: 10 },
    });
    for (const page of [1, 2]) {
      const image = await renderPage(bytes, page);
      const [red, blue] = [image.boundsOf(isRed)!, image.boundsOf(isBlue)!];
      expect(red.left).toBeLessThan(blue.left);
      expect(blue.right).toBeCloseTo(image.width - 10, -0.5);
      expect(blue.top).toBeCloseTo(10, -0.5);
      expect(blue.right - red.left).toBeCloseTo(image.width / 4, -1);
    }
  });

  it("marks only the chosen pages and ignores a scale the page left behind", async () => {
    const document = await documentOf(plainPages(2));
    document.getPage(0).pushOperators(pushGraphicsState(), scale(0.1, 0.1));
    document.getPage(1).pushOperators(popGraphicsState(), popGraphicsState(), scale(0.1, 0.1));
    const bytes = await stamp(await fileOf(document), { pageIndices: [0] });
    expect(center((await renderPage(bytes)).boundsOf(isRed)!)[0]).toBeCloseTo(150, -1);
    expect((await renderPage(bytes, 2)).boundsOf(isRed)).toBeNull();
    const second = await stamp(await fileOf(document), { pageIndices: [1] });
    expect(center((await renderPage(second, 2)).boundsOf(isRed)!)[0]).toBeCloseTo(150, -1);
  });

  it("draws text on several lines", async () => {
    const bytes = await stamp(await fileOf(await documentOf(plainPages(1))), { mark: { ...base.mark, text: "MẬT\nKhông sao chép", fontSize: 20 } });
    const ink = (await renderPage(bytes)).boundsOf(isInk)!;
    expect(ink).toBeTruthy();
    const words = await wordsOf(bytes);
    expect(words.find(({ text }) => text === "MẬT")!.bottom).toBeLessThan(words.find(({ text }) => text === "chép")!.bottom);
  });

  it.each<[Partial<WatermarkInput>, string]>([
    [{ mark: { ...base.mark, text: "  " } }, "watermark.error.empty-text"],
    [{ mark: { ...base.mark, text: "秘密 A" } }, "watermark.error.characters"],
    [{ opacity: 0 }, "watermark.error.settings"],
    [{ opacity: Number.NaN }, "watermark.error.settings"],
    [{ rotation: 400 }, "watermark.error.settings"],
    [{ mark: { ...base.mark, fontSize: 0 } }, "watermark.error.settings"],
    [{ placement: { kind: "tile", gap: -1 } }, "watermark.error.settings"],
    [{ pageIndices: [] }, "watermark.error.no-pages"],
    [{ pageIndices: [4] }, "core.error.page-missing"],
  ])("rejects %j", async (overrides, key) => {
    await expect(stamp(await fileOf(await documentOf(plainPages(1))), overrides)).rejects.toMatchObject({
      code: "invalid-input", info: { message: { key } },
    });
  });

  it("rejects a file that is not an image and names it", async () => {
    const image = { id: "x", name: "chu.txt", blob: new Blob(["not an image"]) };
    await expect(stamp(await fileOf(await documentOf(plainPages(1))), { mark: { kind: "image", image, width: 0.5 } })).rejects.toMatchObject({
      code: "unsupported-file", info: { file: "chu.txt" },
    });
  });
});
