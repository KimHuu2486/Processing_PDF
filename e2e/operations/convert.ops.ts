// Every other operation once in real browsers: codecs, canvases, bundled assets.
import { PDFDocument, rgb } from "@cantoo/pdf-lib";
import { unzipSync } from "fflate";

import type { ComparisonReport } from "../../src/features/compare/operation";
import { decodeImage, pixel, popplerRender, popplerText, qpdfCheck } from "../../src/test/native";
import { encodeJpeg, imagePdf, makeBmp, makeWebp, textInputs } from "../fixtures";
import { expect, test } from "./operations";
import type { OperationPage } from "./protocol";

const toBlob = (bytes: Uint8Array) => new Blob([new Uint8Array(bytes)]);

/** A red square at the top left of the page, text, and an empty second page. */
async function samplePdf(label = "Alpha beta") {
  const document = await PDFDocument.create();
  const page = document.addPage([200, 200]);
  page.drawRectangle({ x: 0, y: 140, width: 60, height: 60, color: rgb(1, 0, 0) });
  page.drawText(label, { x: 20, y: 60, size: 18 });
  document.addPage([200, 200]);
  return document.save();
}

test("reads text and finds blank pages", async ({ operations }) => {
  await operations.addFile("a.pdf", await samplePdf());
  const text = await operations.run("pdf-to-text", { file: { $file: "a.pdf" }, pageSeparator: "form-feed" });
  expect(text.files[0].bytes.toString("utf8")).toContain("Alpha beta");
  const blank = await operations.run("find-blank-pages", { file: { $file: "a.pdf" } });
  expect(JSON.parse(blank.files[0].bytes.toString("utf8"))).toMatchObject({ blank: [1] });
});

test("extracts embedded images", async ({ operations }) => {
  const { bytes } = await imagePdf();
  await operations.addFile("images.pdf", bytes);
  const { files } = await operations.run("extract-images", { file: { $file: "images.pdf" } });
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) expect((await decodeImage(file.bytes)).width).toBeGreaterThan(0);
});

test("compresses a photo with the browser's own codecs", async ({ operations }) => {
  const document = await PDFDocument.create();
  const jpeg = encodeJpeg(1200, 1200, 3, (x, y) => [(x * 37) % 200, (y * 53) % 200, (x * y) % 200]);
  document.addPage([300, 300]).drawImage(await document.embedJpg(jpeg), { x: 0, y: 0, width: 288, height: 288 });
  const source = await document.save();
  await operations.addFile("photo.pdf", source);
  const { files } = await operations.run("compress", { file: { $file: "photo.pdf" }, level: "strong", outputName: "o.pdf" });
  await qpdfCheck(toBlob(files[0].bytes));
  expect(files[0].bytes.length).toBeLessThan(source.length);
  const [before, after] = [(await popplerRender(source))[0], (await popplerRender(files[0].bytes))[0]];
  // The average colour must survive a round trip through the browser's colour handling.
  const mean = ({ data }: { data: ArrayLike<number> }, channel: number) => {
    let sum = 0;
    for (let at = channel; at < data.length; at += 4) sum += data[at];
    return sum / (data.length / 4);
  };
  for (const channel of [0, 1, 2]) expect(Math.abs(mean(before, channel) - mean(after, channel))).toBeLessThan(4);
});

test("changes page colours and compares files", async ({ operations }) => {
  await operations.addFile("a.pdf", await samplePdf());
  await operations.addFile("b.pdf", await samplePdf("Alpha gamma"));
  const inverted = await operations.run("invert", { file: { $file: "a.pdf" }, outputName: "o.pdf" });
  expect(pixel((await popplerRender(inverted.files[0].bytes))[0], 20, 20)).toEqual([0, 255, 255]);
  const gray = await operations.run("grayscale", { file: { $file: "a.pdf" }, outputName: "o.pdf" });
  const [r, g, b] = pixel((await popplerRender(gray.files[0].bytes))[0], 20, 20);
  expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(3);

  const { files } = await operations.run("compare", { before: { $file: "a.pdf" }, after: { $file: "b.pdf" } });
  const report = JSON.parse(files[0].bytes.toString("utf8")) as ComparisonReport;
  expect(report.pages.map(({ status }) => status)).toEqual(["changed", "same"]);
  expect(report.pages[0].text).toEqual([
    { kind: "same", text: "Alpha" }, { kind: "removed", text: "beta" }, { kind: "added", text: "gamma" },
  ]);
  expect(files).toHaveLength(2);
});

test("puts pages on slides", async ({ operations }) => {
  await operations.addFile("a.pdf", await samplePdf());
  const { files } = await operations.run("pdf-to-powerpoint", { file: { $file: "a.pdf" } });
  const image = Object.entries(unzipSync(new Uint8Array(files[0].bytes))).find(([name]) => name.startsWith("ppt/media/image1."));
  expect(pixel(await decodeImage(image![1]), 20, 20)[0]).toBeGreaterThan(240);
});

test("converts WebP, BMP and rejects damaged images", async ({ operations }) => {
  await operations.addFile("a.webp", makeWebp(40, 20, [30, 120, 200]));
  await operations.addFile("b.bmp", makeBmp(40, 20));
  await operations.addFile("broken.webp", makeWebp().subarray(0, 24));
  const input = ($file: string, mimeType: string) => ({ $file, mimeType, rotation: 0 });
  const images = (...items: ReturnType<typeof input>[]) => ({ images: items, outputName: "o.pdf" });
  const { files } = await operations.run("images-to-pdf", images(input("a.webp", "image/webp"), input("b.bmp", "image/bmp")));
  const pages = await popplerRender(files[0].bytes);
  const near = (actual: number[], expected: number[]) =>
    expect(Math.max(...actual.map((value, index) => Math.abs(value - expected[index])))).toBeLessThan(3);
  near(pixel(pages[0], 421, 297), [30, 120, 200]);
  near(pixel(pages[1], 421, 297), [160, 160, 160]);
  expect(await operations.fail("images-to-pdf", images(input("broken.webp", "image/webp")))).toMatchObject({ code: "unsupported-file" });
});

test("draws an SVG without scripts or requests", async ({ operations }) => {
  const { page } = operations;
  const requests: string[] = [];
  page.on("request", (request) => { if (request.url().includes("example.invalid")) requests.push(request.url()); });
  const svg = textInputs().svg.toString().replace("<text", '<rect x="100" width="100" height="100" fill="#00a000"/><text');
  await operations.addFile("a.svg", Buffer.from(svg));
  const result = await page.evaluate(() =>
    (window as unknown as { operationPage: OperationPage }).operationPage.svgToPng("a.svg"));
  const image = await decodeImage(Buffer.from(result.base64, "base64"));
  expect([image.width, image.height]).toEqual([2400, 1200]);
  expect(pixel(image, 1800, 600)).toEqual([0, 160, 0]);
  expect(result.removedReferences).toBe(true);
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => "__pwned" in window)).toBe(false);
});

test("writes TXT and Markdown with the bundled font", async ({ operations }) => {
  const { utf8, markdown } = textInputs();
  await operations.addFile("a.txt", utf8);
  await operations.addFile("a.md", markdown);
  const text = await operations.run("txt-to-pdf", { file: { $file: "a.txt" }, outputName: "o.pdf" });
  expect((await popplerText(toBlob(text.files[0].bytes)))[0]).toContain("Dòng thứ hai");
  const pdf = await operations.run("markdown-to-pdf", { file: { $file: "a.md" }, outputName: "o.pdf" });
  await qpdfCheck(toBlob(pdf.files[0].bytes));
  expect((await popplerText(toBlob(pdf.files[0].bytes)))[0]).toContain("const x = 1;");
});
