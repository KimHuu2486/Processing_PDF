// @vitest-environment node
import { canvases, livePixels } from "../../test/canvas";

import { degrees, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFRef, rgb } from "@cantoo/pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";

import { cmykJpeg, formPdf, navigationPdf } from "../../../e2e/fixtures";
import { embedTextFont } from "../../pdf/textFont";
import { blockDifference, popplerRender, popplerText, qpdfCheck, runNative, withoutNativeTools } from "../../test/native";
import { inputFile, openOutput, runOperation } from "../../test/operation";
import type { LiteralObject } from "../../test/pdfObjects";
import compress from "./compress.op";
import type { CompressInput } from "./operation";

/** Smooth areas with some noise, as in a photo. */
function photo(width: number, height: number, type: "image/jpeg" | "image/png", alpha = false): Buffer {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  const image = context.createImageData(width, height);
  let seed = 7;
  for (let index = 0; index < width * height; index += 1) {
    const [x, y] = [index % width, Math.floor(index / width)];
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const noise = (seed / 2147483648 - 0.5) * 24;
    image.data.set(
      [128 + 100 * Math.sin(x / width * 5) + noise, 128 + 100 * Math.cos(y / height * 4) + noise, 90 + 80 * Math.sin((x + y) / 300) + noise, alpha && x < width / 2 ? 0 : 255],
      4 * index,
    );
  }
  context.putImageData(image, 0, 0);
  return type === "image/png" ? canvas.toBuffer("image/png") : canvas.toBuffer("image/jpeg", 95);
}

interface ListedImage { type: string; width: number; height: number; encoding: string; ppi: number }

/** What poppler's pdfimages lists, one entry per drawn image. */
async function listImages(file: Blob): Promise<ListedImage[]> {
  const { stdout } = await runNative(file, "pdfimages", "-list", "$file");
  return stdout.trim().split("\n").slice(2).map((line) => {
    const cells = line.trim().split(/\s+/);
    return { type: cells[2], width: Number(cells[3]), height: Number(cells[4]), encoding: cells[8], ppi: Number(cells[12]) };
  });
}

async function run(bytes: Uint8Array, level: CompressInput["level"]) {
  const file = inputFile(bytes);
  const { output } = await runOperation(compress, { file, level, outputName: "out.pdf" });
  const blob = output.files[0].blob;
  await qpdfCheck(blob);
  return { file, blob, output };
}

async function photoPdf(image: Buffer, width: number, height: number) {
  const document = await PDFDocument.create();
  const page = document.addPage([400, 400]);
  const embedded = image[0] === 0xff ? await document.embedJpg(image) : await document.embedPng(image);
  page.drawImage(embedded, { x: 20, y: 20, width, height });
  (await embedTextFont(document)).drawText(page, "Văn bản giữ nguyên", { x: 20, y: 370, size: 14 });
  return document.save();
}

describe.skipIf(withoutNativeTools)("compress operation", () => {
  it.each([["light", 220], ["balanced", 150], ["strong", 96]] as const)(
    "at level %s lowers a photo to %i dpi and keeps text and looks",
    async (level, dpi) => {
      const { file, blob } = await run(await photoPdf(photo(1200, 1200, "image/jpeg"), 288, 288), level);
      expect(blob.size).toBeLessThan(file.blob.size * 0.7);
      const [image] = await listImages(blob);
      expect(image.encoding).toBe("jpeg");
      expect(image.ppi).toBeGreaterThan(dpi * 0.95);
      expect(image.ppi).toBeLessThan(dpi * 1.05);
      expect(await popplerText(blob)).toEqual(await popplerText(file.blob));
      expect(blockDifference((await popplerRender(blob))[0], (await popplerRender(file.blob))[0])).toBeLessThan(12);
    },
  );

  it("is smaller at each stronger level", async () => {
    const source = await photoPdf(photo(900, 900, "image/jpeg"), 300, 300);
    const sizes = [];
    for (const level of ["light", "balanced", "strong"] as const) sizes.push((await run(source, level)).blob.size);
    expect(sizes[0]).toBeGreaterThan(sizes[1]);
    expect(sizes[1]).toBeGreaterThan(sizes[2]);
  });

  it("recompresses uncompressed pixels and keeps their transparency", async () => {
    const { file, blob } = await run(await photoPdf(photo(800, 800, "image/png", true), 300, 300), "balanced");
    expect(blob.size).toBeLessThan(file.blob.size / 3);
    const images = await listImages(blob);
    expect(images.map(({ type }) => type)).toEqual(["image", "smask"]);
    expect(images[1].width).toBe(800);
    expect(blockDifference((await popplerRender(blob))[0], (await popplerRender(file.blob))[0])).toBeLessThan(12);
  });

  it("measures the largest use of an image: turned, inside forms and with a user unit", async () => {
    const document = await PDFDocument.create();
    const image = await document.embedJpg(photo(1200, 1200, "image/jpeg"));
    const page = document.addPage([400, 400]);
    page.setRotation(degrees(90));
    page.drawImage(image, { x: 5, y: 5, width: 20, height: 20 });
    page.drawImage(image, { x: 200, y: 20, width: 144, height: 144, rotate: degrees(30) });
    const { blob } = await run(await document.save(), "balanced");
    expect((await listImages(blob))[0].width).toBe(300); // 2 inches at 150 dpi

    const inner = await PDFDocument.load(await photoPdf(photo(1200, 1200, "image/jpeg"), 288, 288));
    const outer = await PDFDocument.create();
    const [form] = await outer.embedPdf(inner);
    outer.addPage([400, 400]).drawPage(form, { xScale: 0.5, yScale: 0.5 });
    expect((await listImages((await run(await outer.save(), "balanced")).blob))[0].width).toBe(300);
    outer.getPage(0).node.set(PDFName.of("UserUnit"), outer.context.obj(2));
    expect((await listImages((await run(await outer.save(), "balanced")).blob))[0].width).toBe(600);
  });

  it("leaves CMYK, masked and /Decode images alone", async () => {
    const document = await PDFDocument.create();
    const { context } = document;
    const jpeg = photo(600, 600, "image/jpeg");
    const add = (dict: LiteralObject, data: Uint8Array) => {
      const ref = context.register(PDFRawStream.of(
        context.obj({ Type: "XObject", Subtype: "Image", Width: 600, Height: 600, BitsPerComponent: 8, ColorSpace: "DeviceRGB", Filter: "DCTDecode", ...dict }),
        data,
      ));
      const page = document.addPage([100, 100]);
      page.node.setXObject(PDFName.of("Im"), ref);
      page.node.set(PDFName.of("Contents"), context.register(context.stream("50 0 0 50 0 0 cm /Im Do")));
      return ref;
    };
    const refs = [
      add({ Decode: [1, 0, 1, 0, 1, 0] }, jpeg),
      add({ Mask: [0, 10, 0, 10, 0, 10] }, jpeg),
      add({ ColorSpace: "DeviceCMYK", Width: 32, Height: 16 }, cmykJpeg()),
      add({ ImageMask: true, ColorSpace: undefined, BitsPerComponent: 1, Filter: undefined }, new Uint8Array(75 * 600).fill(0xaa)),
    ];
    const expected = refs.slice(0, 3).map((ref) => (context.lookup(ref) as PDFRawStream).contents);
    const { output } = await run(await document.save(), "strong");
    const result = await openOutput(output);
    result.getPages().slice(0, 3).forEach((page, index) => {
      const image = page.node.Resources()!.lookup(PDFName.of("XObject")) as unknown as { lookup(name: PDFName): PDFRawStream };
      expect(Buffer.from(image.lookup(PDFName.of("Im")).contents).equals(Buffer.from(expected[index])), `image ${index}`).toBe(true);
    });
  });

  it("without loss changes no pixel, and packs loose and unused data", async () => {
    const document = await PDFDocument.load(await photoPdf(photo(300, 300, "image/png"), 300, 300));
    document.context.register(document.context.stream("unused ".repeat(5000)));
    const page = document.getPage(0);
    page.node.addContentStream(document.context.register(document.context.stream("0 0 m 9 9 l S ".repeat(3000))));
    const { file, blob } = await run(await document.save({ useObjectStreams: false }), "lossless");
    expect(blob.size).toBeLessThan(file.blob.size - 70_000);
    expect((await popplerRender(blob, 100))[0].data).toEqual((await popplerRender(file.blob, 100))[0].data);
    expect((await openOutput({ files: [{ name: "", mimeType: "", blob }] })).context.enumerateIndirectObjects()
      .every(([ref]) => ref instanceof PDFRef)).toBe(true);
  });

  it("keeps bookmarks, links and form values", async () => {
    for (const { bytes } of [await navigationPdf(), await formPdf()]) {
      const before = await PDFDocument.load(bytes);
      before.context.register(before.context.stream("x".repeat(9000)));
      const { output } = await run(await before.save({ useObjectStreams: false }), "strong");
      const after = await openOutput(output);
      expect(after.catalog.has(PDFName.of("Outlines"))).toBe(before.catalog.has(PDFName.of("Outlines")));
      expect(after.getForm().getFields().map((field) => field.getName())).toEqual(before.getForm().getFields().map((field) => field.getName()));
      expect(after.getPages().map(({ node }) => node.Annots()?.size())).toEqual(before.getPages().map(({ node }) => node.Annots()?.size()));
    }
  });

  it("returns the original instead of a file that is not smaller", async () => {
    const document = await PDFDocument.create();
    document.addPage([100, 100]).drawRectangle({ x: 0, y: 0, width: 9, height: 9, color: rgb(1, 0, 0) });
    const { file } = await run(await document.save(), "lossless");
    const again = await runOperation(compress, { file, level: "strong", outputName: "out.pdf" });
    expect(again.output.files[0].blob).toBe(file.blob);
    expect(again.output.warnings).toEqual([{ key: "compress.not-smaller" }]);
  });

  it("releases every canvas", async () => {
    canvases.splice(0);
    await run(await photoPdf(photo(1000, 1000, "image/jpeg"), 100, 100), "strong");
    expect(canvases.length).toBeGreaterThan(0);
    expect(livePixels()).toBe(0);
  });

  it("warns that a digital signature ends", async () => {
    const document = await PDFDocument.load(await photoPdf(photo(500, 500, "image/jpeg"), 100, 100));
    const field = document.context.register(document.context.obj({ FT: "Sig", T: PDFHexString.fromText("s"), V: { Type: "Sig" } }));
    document.catalog.set(PDFName.of("AcroForm"), document.context.obj({ Fields: [field], SigFlags: 3 }));
    expect((await run(await document.save(), "strong")).output.warnings).toEqual([{ key: "compress.signature-invalid" }]);
  });

  it("rejects an unknown level", async () => {
    await expect(run(new Uint8Array(), "extreme" as "strong")).rejects.toMatchObject({ code: "invalid-input" });
  });
});
