import { PDFDocument } from "@cantoo/pdf-lib";

import { makePng } from "./fixtures";
import { expectPdfDownload, jpegFile, openTool, pngFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("kiểm tra ảnh khi thêm và nhận diện PNG mang tên JPG", async ({ page }) => {
  await openTool(page, "images-to-pdf", "Ảnh sang PDF");
  await upload(page, [
    pngFile("good.png"),
    pngFile("empty.png", Buffer.alloc(0)),
    pngFile("truncated.png", makePng().subarray(0, 24)),
    jpegFile("renamed.jpg", makePng()),
  ]);
  await expect(page.getByText(/2 ảnh ·/)).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("empty.png");
  await expect(page.getByRole("alert")).toContainText("truncated.png");
  await expect.poll(() => page.locator("img").evaluateAll((images) =>
    images.every((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0),
  )).toBe(true);
  await page.getByRole("button", { name: "Tạo PDF từ ảnh" }).click();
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
  await page.getByRole("button", { name: "Xoay doc.png sang phải" }).click();
  await page.getByRole("button", { name: "Tạo PDF từ ảnh" }).click();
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
