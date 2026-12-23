import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";

import { makePdf, makePng, makeWebp } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, pngFile, upload } from "./support/app";
import { expect, test } from "./support/test";

const TITLE = "Hình mờ và nền";

/** Images in the result, with their size in pixels. */
async function imagesOf(bytes: Buffer) {
  const document = await PDFDocument.load(bytes);
  return document.context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .filter((object) => object instanceof PDFRawStream)
    .map(({ dict }: { dict: PDFDict }) => dict)
    .filter((dict) => dict.get(PDFName.of("Subtype")) === PDFName.of("Image") && dict.has(PDFName.of("SMask")))
    .map((dict) => [dict.get(PDFName.of("Width"))?.toString(), dict.get(PDFName.of("Height"))?.toString()]);
}

test("a text over chosen pages", async ({ page }) => {
  await openTool(page, "watermark", TITLE);
  await upload(page, pdfFile("hop-dong.pdf", await makePdf(3)));
  await page.getByRole("textbox", { name: "Chữ trên trang" }).fill("Lưu hành nội bộ");
  await expect(page.locator("svg text")).toHaveText("Lưu hành nội bộ");
  await page.getByRole("button", { name: "Thêm tùy chọn" }).click();
  await page.getByRole("spinbutton", { name: "Góc nghiêng (độ)" }).fill("0");
  await page.getByRole("textbox", { name: "Trang áp dụng" }).fill("1, 3");
  await page.getByRole("button", { name: "Thêm hình mờ" }).click();
  const { download, pages } = await expectPdfDownload(page);
  expect(download.suggestedFilename()).toBe("hop-dong_watermarked.pdf");
  expect(pages.map((text) => text.includes("Lưu hành nội bộ"))).toEqual([true, false, true]);
  expect(pages.map((text) => /Trang thu \d/.exec(text)?.[0])).toEqual(["Trang thu 1", "Trang thu 2", "Trang thu 3"]);
});

test("a logo, after a file of another type is refused", async ({ page }) => {
  await openTool(page, "watermark", TITLE);
  await upload(page, pdfFile("a.pdf", await makePdf(1)));
  await page.locator("label", { hasText: "Ảnh hoặc logo" }).click();
  const choose = async (file: Parameters<typeof upload>[1]) => {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /^(Chọn|Đổi) ảnh$/ }).click();
    await (await chooser).setFiles(file);
  };
  await choose({ name: "logo.webp", mimeType: "image/webp", buffer: makeWebp() });
  await expect(page.getByRole("alert")).toContainText("logo.webp");
  await choose(pngFile("logo.png", makePng(40, 20)));
  await expect(page.locator("svg image")).toHaveCount(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Thêm hình mờ" }).click();
  expect(await imagesOf((await expectPdfDownload(page)).bytes)).toEqual([["40", "20"]]);
});

test("a background color under the text of the page", async ({ page }) => {
  await openTool(page, "watermark?mode=background", TITLE);
  await upload(page, pdfFile("a.pdf", await makePdf(2)));
  await expect(page.locator("svg rect")).toHaveCount(1);
  // The page is drawn without paper, so that the color shows through as in the result.
  await expect
    .poll(() =>
      page.locator("canvas").last().evaluate((canvas: HTMLCanvasElement) =>
        canvas.getContext("2d")!.getImageData(canvas.width - 2, canvas.height - 2, 1, 1).data[3]),
    )
    .toBe(0);
  await page.getByRole("button", { name: "Thêm nền" }).click();
  await expect(page.getByText("Đã thêm nền vào 2 trang")).toBeVisible();
  expect((await expectPdfDownload(page)).pages).toEqual(["Trang thu 1", "Trang thu 2"]);
});
