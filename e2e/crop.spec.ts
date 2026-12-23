import { PDFDocument } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("crop áp dụng cùng tỷ lệ cho toàn bộ trang và luôn cảnh báo redaction", async ({
  page,
}) => {
  await openTool(page, "crop", "Cắt lề PDF");
  await expect(page.getByText("Crop không phải redaction.")).toBeVisible();
  await upload(page, pdfFile("crop.pdf", await makePdf(3)));
  await expect(page.getByText("1/3")).toBeVisible();
  await page.getByRole("spinbutton", { name: "Trên" }).fill("5");
  await page
    .getByRole("radio", { name: "Tất cả 3 trang theo cùng tỷ lệ" })
    .check();
  await page.getByRole("button", { name: "Áp dụng CropBox" }).click();
  const { bytes } = await expectPdfDownload(page);
  const output = await PDFDocument.load(bytes);
  expect(output.getPageCount()).toBe(3);
  output.getPages().forEach((pdfPage, index) => {
    const originalHeight = 595 + index * 10;
    expect(pdfPage.getMediaBox()).toEqual({
      x: 0,
      y: 0,
      width: 420 + index * 10,
      height: originalHeight,
    });
    expect(pdfPage.getCropBox().height).toBeCloseTo(originalHeight * 0.95);
  });
});
