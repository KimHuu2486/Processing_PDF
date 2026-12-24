import { PDFDocument } from "@cantoo/pdf-lib";

import { pixel, popplerRender } from "../src/test/native";
import { makeBmp, makePng, makeWebp } from "./fixtures";
import { expectPdfDownload, jpegFile, openTool, pngFile, rowAction, upload } from "./support/app";
import { expect, test } from "./support/test";

test("kiểm tra ảnh khi thêm và nhận diện PNG mang tên JPG", async ({ page }) => {
  await openTool(page, "images-to-pdf", "Ảnh sang PDF");
  await upload(page, [
    pngFile("good.png"),
    pngFile("empty.png", Buffer.alloc(0)),
    pngFile("truncated.png", makePng().subarray(0, 24)),
    jpegFile("renamed.jpg", makePng()),
  ]);
  await expect(page.getByText(/2 ảnh, /)).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("empty.png");
  await expect(page.getByRole("alert")).toContainText("truncated.png");
  await expect.poll(() => page.locator("img").evaluateAll((images) =>
    images.every((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0),
  )).toBe(true);
  await page.getByRole("button", { name: "Tạo PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
});

test("chuyển JPG và PNG alpha thành PDF", async ({ page }) => {
  await openTool(page, "images-to-pdf", "Ảnh sang PDF");
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  const browserJpeg = await page.screenshot({ type: "jpeg", quality: 70 });
  await upload(page, [
    pngFile("doc.png", makePng(8, 12, true)),
    jpegFile("anh-chup.jpg", browserJpeg),
  ]);
  await expect(page.getByText(/2 ảnh/)).toBeVisible();
  await rowAction(page, "doc.png", "Xoay phải");
  await page.getByRole("button", { name: "Tạo PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  const output = await PDFDocument.load(bytes);
  expect(output.getPageCount()).toBe(2);
  const jpegPageSize =
    viewport && viewport.width > viewport.height
      ? { width: 841.89, height: 595.28 }
      : { width: 595.28, height: 841.89 };
  expect(output.getPages().map((pdfPage) => pdfPage.getSize())).toEqual([
    { width: 841.89, height: 595.28 },
    jpegPageSize,
  ]);
});

test("chuyển WebP, BMP và SVG, và nói rõ phần nằm ngoài tệp SVG", async ({ page }) => {
  await openTool(page, "images-to-pdf", "Ảnh sang PDF");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#00a000"/>
    <image href="https://example.invalid/i.png" width="10" height="10"/><script>window.__pwned = true</script></svg>`;
  await upload(page, [
    { name: "a.webp", mimeType: "image/webp", buffer: Buffer.from(makeWebp(40, 20, [30, 120, 200])) },
    { name: "b.bmp", mimeType: "image/bmp", buffer: Buffer.from(makeBmp(40, 20)) },
    { name: "so-do.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) },
  ]);
  await expect(page.getByText(/3 ảnh, /)).toBeVisible();
  await expect(page.getByText("Có phần nằm ngoài tệp nên không hiện được: so-do.svg")).toBeVisible();
  await page.getByRole("button", { name: "Tạo PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  const pages = await popplerRender(new Uint8Array(bytes));
  const expected = [[30, 120, 200], [160, 160, 160], [0, 160, 0]];
  expect(pages).toHaveLength(3);
  pages.forEach((image, index) =>
    pixel(image, 421, 297).slice(0, 3).forEach((value, channel) =>
      expect(Math.abs(value - expected[index][channel])).toBeLessThan(4)));
  expect(await page.evaluate(() => "__pwned" in window)).toBe(false);
});
