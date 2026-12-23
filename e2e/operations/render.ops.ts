// The shared renderer in real browsers: assets, soft masks, memory, cancellation.
import { readFileSync } from "node:fs";

import { PDFDocument, PDFName, rgb } from "@cantoo/pdf-lib";

import { blockDifference, decodeImage, pixel, popplerRender } from "../../src/test/native";
import { makeCjkPdf, makeJpxPdf } from "../../src/test/pdfFixtures";
import { expect, test } from "./operations";

const png = { format: "png", dpi: 144 };

test("draws what needs the bundled decoders, CMaps and standard fonts like poppler", async ({ operations }) => {
  const document = await PDFDocument.create();
  document.addPage([200, 100]).drawText("Helvetica 123", { x: 20, y: 40, size: 22 });
  await operations.addFile("standard.pdf", await document.save());
  await operations.addFile("jpx.pdf", makeJpxPdf());
  await operations.addFile("cjk.pdf", makeCjkPdf());

  const standard = await operations.run("pdf-to-images", { file: { $file: "standard.pdf" }, ...png });
  const [expected] = await popplerRender(await document.save(), 144);
  expect(blockDifference(await decodeImage(standard.files[0].bytes), expected, 16)).toBeLessThan(40);

  const jpx = await operations.run("pdf-to-images", { file: { $file: "jpx.pdf" }, ...png });
  expect(pixel(await decodeImage(jpx.files[0].bytes), 100, 100)).toEqual([0, 160, 0]);

  const cjk = await decodeImage((await operations.run("pdf-to-images", { file: { $file: "cjk.pdf" }, ...png })).files[0].bytes);
  expect(cjk.data.filter((value, index) => index % 4 === 0 && value < 100).length).toBeGreaterThan(300);
});

test("applies a luminosity soft mask without a DOM", async ({ operations }) => {
  const document = await PDFDocument.create();
  const page = document.addPage([100, 100]);
  const { context } = document;
  // White on the left half, black on the right: only the left half stays visible.
  const group = context.register(context.stream("1 g 0 0 50 100 re f 0 g 50 0 50 100 re f", {
    Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 100], Group: { S: "Transparency", CS: "DeviceGray" },
  }));
  const state = context.obj({ SMask: { Type: "Mask", S: "Luminosity", G: group } });
  page.node.setExtGState(PDFName.of("Masked"), state);
  page.node.set(PDFName.of("Contents"), context.register(context.stream("/Masked gs 0 0 1 rg 0 0 100 100 re f")));
  await operations.addFile("mask.pdf", await document.save());
  const { files } = await operations.run("pdf-to-images", { file: { $file: "mask.pdf" }, ...png });
  const image = await decodeImage(files[0].bytes);
  expect(pixel(image, 50, 100)).toEqual([0, 0, 255]);
  expect(pixel(image, 150, 100)).toEqual([255, 255, 255]);
});

async function longPdf(pages: number) {
  const document = await PDFDocument.create();
  for (let index = 0; index < pages; index += 1) {
    const page = document.addPage([595, 842]);
    page.drawRectangle({ x: 50, y: 50, width: 400, height: 3 * index + 1, color: rgb(0.2, 0.4, index / pages) });
    page.drawText(`Page ${index + 1}`, { x: 50, y: 780, size: 20 });
  }
  return document.save();
}

/** Resident megabytes of the given processes. */
function residentMemory(pids: readonly number[]): number {
  return pids.reduce((sum, pid) => {
    const status = readFileSync(`/proc/${pid}/status`, "utf8");
    return sum + Number(/VmRSS:\s+(\d+)/.exec(status)?.[1] ?? 0) / 1024;
  }, 0);
}

test("renders 200 pages in steady memory", async ({ operations, browserName }) => {
  test.skip(browserName !== "chromium" || process.platform !== "linux", "reads the memory of Chromium's processes");
  await operations.addFile("long.pdf", await longPdf(200));
  const browser = await operations.page.context().browser()!.newBrowserCDPSession();
  const { processInfo } = await browser.send("SystemInfo.getProcessInfo");
  const renderers = processInfo.filter(({ type }) => type === "renderer").map(({ id }) => id);
  expect(renderers.length).toBeGreaterThan(0);
  const samples: [fraction: number, megabytes: number][] = [];
  const job = operations.run("pdf-to-images", { file: { $file: "long.pdf" }, format: "jpg", dpi: 150 });
  let running = true;
  void job.finally(() => { running = false; });
  while (running) {
    const fraction = Number(await operations.page.evaluate(() => document.body.dataset.fraction ?? "0"));
    samples.push([fraction, residentMemory(renderers)]);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  expect((await job).files).toHaveLength(200);
  const peak = (from: number, to: number) =>
    Math.max(...samples.filter(([fraction]) => fraction >= from && fraction <= to).map(([, memory]) => memory));
  const [early, late] = [peak(0.1, 0.4), peak(0.7, 0.9)];
  console.log(`renderer peak: ${early.toFixed(0)} MB at 10-40%, ${late.toFixed(0)} MB at 70-90%`);
  // 100 kept pages of 150 dpi pixels would add 870 MB.
  expect(late).toBeLessThan(early + 150);
});

test("cancelling ends the operation and its PDF.js worker", async ({ operations, browserName }) => {
  await operations.addFile("long.pdf", await longPdf(200));
  const { page } = operations;
  const targets = new Set<string>();
  const seesTargets = browserName === "chromium";
  if (seesTargets) {
    const browser = await page.context().browser()!.newBrowserCDPSession();
    browser.on("Target.targetCreated", ({ targetInfo }) => { if (targetInfo.type === "worker") targets.add(targetInfo.targetId); });
    browser.on("Target.targetDestroyed", ({ targetId }) => void targets.delete(targetId));
    await browser.send("Target.setDiscoverTargets", { discover: true });
  }
  const job = operations.fail("pdf-to-images", { file: { $file: "long.pdf" }, format: "jpg", dpi: 200 });
  await expect(page.locator("body[data-fraction^='0.0']")).toBeAttached({ timeout: 30_000 });
  if (seesTargets) expect(targets.size, "operation and PDF.js workers").toBe(2);
  await page.evaluate(() => (window as unknown as { operationPage: { cancel(): void } }).operationPage.cancel());
  expect((await job).code).toBe("cancelled");
  const reached = await page.evaluate(() => document.body.dataset.fraction);
  await expect.poll(() => page.workers().length).toBe(0);
  if (seesTargets) await expect.poll(() => targets.size).toBe(0);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.body.dataset.fraction)).toBe(reached);
});

test("saves WebP where the browser can, and says so where it cannot", async ({ operations }) => {
  await operations.addFile("long.pdf", await longPdf(1));
  const input = { file: { $file: "long.pdf" }, format: "webp", dpi: 72 };
  const canEncode = await operations.page.evaluate(async () => {
    const canvas = new OffscreenCanvas(1, 1);
    canvas.getContext("2d");
    return (await canvas.convertToBlob({ type: "image/webp" })).type === "image/webp";
  });
  if (canEncode) {
    const { files } = await operations.run("pdf-to-images", input);
    expect(files[0].bytes.toString("latin1", 8, 12)).toBe("WEBP");
  } else {
    expect((await operations.fail("pdf-to-images", input)).key).toBe("pdf-to-images.no-webp");
  }
});
