import { PDFDocument } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("đánh số trang với phạm vi và vị trí tùy chọn", async ({ page }) => {
  await openTool(page, "page-numbers", "Đánh số trang");
  await upload(page, pdfFile("danh-so.pdf", await makePdf(3)));
  await expect(page.getByText(/3 trang/)).toBeVisible();
  await page.getByRole("spinbutton", { name: "Từ trang" }).fill("2");
  await page.getByRole("spinbutton", { name: "Đến trang" }).fill("3");
  await page.getByRole("spinbutton", { name: "Số bắt đầu" }).fill("7");
  await page.getByRole("button", { name: /Vị trí/ }).click();
  await page.getByRole("option", { name: "Trên phải" }).click();
  await page.getByRole("button", { name: "Thêm số trang" }).click();
  const { bytes } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(3);
});
