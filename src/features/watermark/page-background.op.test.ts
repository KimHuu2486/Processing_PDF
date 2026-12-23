// @vitest-environment node
import { describe, expect, it } from "vitest";

import { runOperation } from "../../test/operation";
import { inspectPdf, outputBytes, renderPage } from "../../test/pdfTools";
import { documentOf, fileOf, plainPages } from "../../test/richPdf";
import { isBlue, isDark, isRed, twoColorImage } from "../../test/images.node";
import type { PageBackgroundInput } from "./operation";
import pageBackground from "./page-background.op";

const apply = async (file: PageBackgroundInput["file"], background: PageBackgroundInput["background"], more: Partial<PageBackgroundInput> = {}) =>
  outputBytes((await runOperation(pageBackground, { file, background, opacity: 1, outputName: "nen.pdf", ...more })).output);

describe("page background", () => {
  it("fills the visible page behind its content", async () => {
    const document = await documentOf([{ media: [50, 50, 300, 400], crop: [70, 90, 200, 300], rotation: 90 }, {}]);
    const bytes = await apply(await fileOf(document), { kind: "color", color: [1, 1, 0] }, { pageIndices: [0] });
    expect((await inspectPdf(bytes)).pages).toEqual(["P1", "P2"]);
    const image = await renderPage(bytes);
    for (const [x, y] of [[0, 0], [299, 0], [0, 199], [299, 199]]) expect(image.at(x, y)).toEqual([255, 255, 0]);
    expect(image.boundsOf(isDark)).not.toBeNull();
    expect((await renderPage(bytes, 2)).at(5, 5)).toEqual([255, 255, 255]);
  });

  it("covers, contains or stretches an image, upright on rotated pages", async () => {
    const document = await documentOf([{ media: [0, 0, 200, 400], rotation: 90 }]);
    const file = await fileOf(document); // shown as 400 x 200
    const image = twoColorImage(100, 100);
    const cover = await renderPage(await apply(file, { kind: "image", image, fit: "cover" }));
    expect(isRed(cover.at(2, 2)) && isBlue(cover.at(397, 197))).toBe(true);
    const contain = await renderPage(await apply(file, { kind: "image", image, fit: "contain" }));
    expect(contain.at(50, 10)).toEqual([255, 255, 255]);
    expect(isRed(contain.at(110, 10)) && isBlue(contain.at(290, 10))).toBe(true);
    const stretch = await renderPage(await apply(file, { kind: "image", image, fit: "stretch" }));
    expect(isRed(stretch.at(190, 5)) && isBlue(stretch.at(210, 195))).toBe(true);
  });

  it("rejects bad colours and opacity", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    await expect(apply(file, { kind: "color", color: [2, 0, 0] })).rejects.toMatchObject({ info: { message: { key: "watermark.error.settings" } } });
    await expect(apply(file, { kind: "color", color: [1, 0, 0] }, { opacity: 2 })).rejects.toMatchObject({ code: "invalid-input" });
  });
});
