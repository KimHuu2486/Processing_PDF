// @vitest-environment node
import { PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import type { PageRotation } from "../../pdf/types";
import { isBlue, isRed, twoColorImage } from "../../test/images.node";
import { runOperation } from "../../test/operation";
import { decodedPdf, inspectPdf, outputBytes, renderPage, wordsOf } from "../../test/pdfTools";
import { documentOf, fileOf, plainPages } from "../../test/richPdf";
import type { SignInput } from "./operation";
import sign from "./sign.op";

const image = { kind: "image", image: 0, pageIndex: 0, x: 60, y: 40, width: 80, height: 40 } as const;
const text = { kind: "text", text: "Trần Thị Ánh", color: [0, 0, 0], pageIndex: 0, x: 60, y: 40, width: 120, height: 27 } as const;
const run = async (file: SignInput["file"], marks: SignInput["marks"], images = [twoColorImage(40, 20)]) =>
  (await runOperation(sign, { file, images, marks, outputName: "ky.pdf" })).output;

describe("sign", () => {
  it.each<PageRotation>([0, 90, 180, 270])("puts a picture where the user sees it on a cropped page rotated by %i", async (rotation) => {
    const document = await documentOf([{ media: [20, 30, 400, 500], crop: [60, 80, 300, 260], rotation }]);
    const raster = await renderPage(await outputBytes(await run(await fileOf(document), [image])));
    const red = raster.boundsOf(isRed)!;
    const blue = raster.boundsOf(isBlue)!;
    expect([red.left, red.top, red.bottom].map((edge, index) => Math.abs(edge - [60, 40, 80][index]))).toEqual(Array(3).fill(expect.toSatisfy((off: number) => off <= 1.5)));
    expect(Math.abs(blue.right - 140)).toBeLessThanOrEqual(1.5);
    expect(blue.left).toBeGreaterThan(red.left);
  });

  it("follows the unit of a page", async () => {
    const document = await documentOf(plainPages(1));
    document.getPage(0).node.set(PDFName.of("UserUnit"), document.context.obj(2));
    // The page is twice as large as its numbers say, and poppler draws it at that size or half of it.
    const raster = await renderPage(await outputBytes(await run(await fileOf(document), [image])));
    const { width } = document.getPage(0).getSize();
    const drawn = raster.width / (2 * width);
    const red = raster.boundsOf(isRed)!;
    expect(red.left / drawn).toBeCloseTo(60, -1);
  });

  it("writes text that can be searched, sized by its box", async () => {
    const bytes = await outputBytes(await run(await fileOf(await documentOf(plainPages(1))), [text]));
    expect((await inspectPdf(bytes)).pages[0].normalize("NFC")).toContain("Trần Thị Ánh");
    const [first] = (await wordsOf(bytes)).filter((word) => word.text.normalize("NFC") === "Trần");
    expect(first.left).toBeCloseTo(60, 0);
    expect(first.top).toBeGreaterThan(35);
    expect(first.bottom).toBeLessThan(72);
  });

  it("writes each line of a text below the one before", async () => {
    const marks = [{ ...text, text: "Một\nHai", height: 54 }];
    const words = await wordsOf(await outputBytes(await run(await fileOf(await documentOf(plainPages(1))), marks)));
    const find = (wanted: string) => words.find((word) => word.text.normalize("NFC") === wanted)!;
    expect(find("Hai").top - find("Một").top).toBeCloseTo(27, 0);
  });

  it("stores a picture once, however many pages it is on", async () => {
    const file = await fileOf(await documentOf(plainPages(3)));
    const output = await run(file, [0, 1, 2].map((pageIndex) => ({ ...image, pageIndex })));
    const bytes = await outputBytes(output);
    expect((await decodedPdf(bytes)).match(/\/Subtype \/Image/g)).toHaveLength(1);
    expect((await renderPage(bytes, 3)).boundsOf(isRed)).not.toBeNull();
    expect(output.files[0].name).toBe("ky.pdf");
    expect(output.warnings).toEqual([]);
  });

  it("warns that digital signatures in the file end", async () => {
    const document = await documentOf(plainPages(1));
    const { context, catalog } = document;
    const field = context.obj({ FT: "Sig", V: context.obj({ Type: "Sig" }) });
    catalog.set(PDFName.of("AcroForm"), context.obj({ Fields: [context.register(field)] }));
    expect((await run(await fileOf(document), [image])).warnings).toEqual([{ key: "sign.warning.signature" }]);
  });

  it("refuses what it cannot place or write", async () => {
    const file = await fileOf(await documentOf(plainPages(1)));
    const key = (promise: Promise<unknown>) => promise.then(() => "no error", (error) => error.info.message.key);
    expect(await key(run(file, []))).toBe("sign.error.nothing");
    expect(await key(run(file, [{ ...image, pageIndex: 7 }]))).toBe("core.error.page-missing");
    expect(await key(run(file, [{ ...image, width: 0 }]))).toBe("sign.error.mark");
    expect(await key(run(file, [{ ...image, image: 3 }]))).toBe("sign.error.mark");
    expect(await key(run(file, [{ ...text, text: "漢字" }]))).toBe("sign.error.characters");
  });
});
