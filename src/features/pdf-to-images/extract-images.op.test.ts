// @vitest-environment node
import "../../test/canvas";

import { PDFDocument, type PDFImage, PDFName, type PDFPage, PDFRawStream, type PDFRef } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { cmykJpeg, encodeJpeg, makePng } from "../../../e2e/fixtures";
import { decodeImage, runNative, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import type { LiteralObject } from "../../test/pdfObjects";
import { makeJpxPdf } from "../../test/pdfFixtures";
import extractImages from "./extract-images.op";

const bytes = async (blob: Blob) => Buffer.from(await blob.arrayBuffer());
const jpeg = encodeJpeg(32, 16, 3, (x) => (x < 2 ? [76, 85, 255] : [150, 44, 21]));

async function pdf(build: (document: PDFDocument) => Promise<void>, name = "Ảnh.pdf") {
  const document = await PDFDocument.create();
  await build(document);
  return inputFile(await document.save(), name);
}

function addPage(document: PDFDocument, ...images: PDFImage[]): PDFPage {
  const page = document.addPage([200, 200]);
  images.forEach((image, index) => page.drawImage(image, { x: 10 * index, y: 0, width: 50, height: 50 }));
  return page;
}

/** Adds an image XObject that pdf-lib cannot create itself. */
function addRawImage(document: PDFDocument, dict: LiteralObject, data: Uint8Array): PDFRef {
  const { context } = document;
  const ref = context.register(
    PDFRawStream.of(context.obj({ Type: "XObject", Subtype: "Image", BitsPerComponent: 8, ...dict }), data),
  );
  const page = document.addPage([100, 100]);
  page.node.setXObject(PDFName.of("Raw"), ref);
  page.node.set(PDFName.of("Contents"), context.register(context.stream("50 0 0 50 0 0 cm /Raw Do")));
  return ref;
}

const run = async (file: Awaited<ReturnType<typeof pdf>>, pages?: number[]) =>
  (await runOperation(extractImages, { file, pages })).output;

describe("extract-images operation", () => {
  it("returns the original JPEG bytes", async () => {
    const { files } = await run(await pdf(async (document) => void addPage(document, await document.embedJpg(jpeg))));
    expect(files.map(({ name, mimeType }) => [name, mimeType])).toEqual([["Ảnh_image-1.jpg", "image/jpeg"]]);
    expect((await bytes(files[0].blob)).equals(jpeg)).toBe(true);
  });

  it("returns an original CMYK JPEG and an original JPEG 2000 file", async () => {
    const cmyk = cmykJpeg();
    const { files } = await run(await pdf(async (document) => void addPage(document, await document.embedJpg(cmyk))));
    expect((await bytes(files[0].blob)).equals(cmyk)).toBe(true);
    const jpx = (await run(inputFile(makeJpxPdf()))).files[0];
    expect(jpx).toMatchObject({ name: "source_image-1.jp2", mimeType: "image/jp2" });
    expect((await bytes(jpx.blob)).toString("latin1", 4, 8)).toBe("jP  ");
  });

  it("restores transparency from the soft mask, pixel for pixel", async () => {
    const png = makePng(8, 12, true);
    const { files } = await run(await pdf(async (document) => void addPage(document, await document.embedPng(png))));
    expect(files[0].mimeType).toBe("image/png");
    const [actual, expected] = [await decodeImage(files[0].blob), await decodeImage(png)];
    expect([actual.width, actual.height]).toEqual([8, 12]);
    // Canvases store colour multiplied by alpha, which costs a few levels.
    expected.data.forEach((value, index) => {
      if (Math.abs(actual.data[index] - value) > 3) throw new Error(`byte ${index}: ${actual.data[index]} is not ${value}`);
    });
  });

  it("applies a palette and a /Decode array", async () => {
    const file = await pdf(async (document) => {
      const palette = document.context.register(document.context.stream(new Uint8Array([255, 0, 0, 0, 0, 255])));
      addRawImage(
        document,
        { Width: 8, Height: 2, BitsPerComponent: 1, ColorSpace: ["Indexed", "DeviceRGB", 1, palette], Decode: [1, 0] },
        new Uint8Array([0b11110000, 0b00001111]),
      );
    });
    const { data } = await decodeImage((await run(file)).files[0].blob);
    // /Decode [1 0] swaps the entries: a set bit is red, a clear one blue.
    const [red, blue] = [[255, 0, 0, 255], [0, 0, 255, 255]].map((color) => Array(4).fill(color).flat());
    expect([...data]).toEqual([...red, ...blue, ...blue, ...red]);
  });

  it.skipIf(withoutNativeTools)("decodes compressed raw pixels like pdfimages", async () => {
    const png = makePng(40, 30, false);
    const file = await pdf(async (document) => void addPage(document, await document.embedPng(png)));
    const { outputs } = await runNative(file.blob, "pdfimages", "-png", "$file", "$dir/image");
    const actual = await decodeImage((await run(file)).files[0].blob);
    expect([...actual.data]).toEqual([...(await decodeImage([...outputs.values()][0])).data]);
  });

  it("saves an image once, however often and under however many objects it occurs", async () => {
    const { files } = await run(await pdf(async (document) => {
      const image = await document.embedJpg(jpeg);
      addPage(document, image, await document.embedJpg(jpeg));
      addPage(document, image);
    }));
    expect(files).toHaveLength(1);
  });

  it("finds images in nested forms and takes selected pages only", async () => {
    const file = await pdf(async (document) => {
      const inner = await PDFDocument.create();
      addPage(inner, await inner.embedJpg(jpeg));
      const [form] = await document.embedPdf(await inner.save());
      document.addPage([200, 200]).drawPage(form);
      addPage(document, await document.embedPng(makePng(5, 5, false)));
    });
    expect((await run(file, [0])).files.map(({ mimeType }) => mimeType)).toEqual(["image/jpeg"]);
    expect((await run(file, [1])).files.map(({ mimeType }) => mimeType)).toEqual(["image/png"]);
  });

  it("does not return an image that the page lists but does not draw", async () => {
    const file = await pdf(async (document) => {
      const image = await document.embedJpg(jpeg);
      await image.embed();
      document.addPage([100, 100]).node.setXObject(PDFName.of("Unused"), image.ref);
    });
    await expect(run(file)).rejects.toMatchObject({
      info: { code: "unsupported-file", message: { key: "pdf-to-images.no-images" } },
    });
  });

  it("tells about pictures written into the page itself", async () => {
    const file = await pdf(async (document) => {
      const page = addPage(document, await document.embedJpg(jpeg));
      const { context } = document;
      await document.flush();
      const inline = context.register(context.stream("q 9 0 0 9 0 0 cm BI /W 1 /H 1 /BPC 8 /CS /G ID a EI Q"));
      page.node.addContentStream(inline);
    });
    const { files, warnings } = await run(file);
    expect(files).toHaveLength(1);
    expect(warnings).toEqual([{ key: "pdf-to-images.inline-images", params: { pages: "1" } }]);
  });
});
