import { PDFDocument } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, togglePage, upload } from "./support/app";
import { expect, test } from "./support/test";

test("all pages turn at once, and selected pages on their own", async ({ page }) => {
  await openTool(page, "rotate", "Xoay trang");
  await upload(page, pdfFile("nguon.pdf", await makePdf(3)));
  await page.getByRole("button", { name: "Xoay phải" }).click();
  await togglePage(page, 2);
  await page.getByRole("button", { name: "Xoay trái" }).click();
  await page.getByRole("button", { name: "Lưu PDF" }).click();
  const { bytes, pages } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getPages().map((item) => item.getRotation().angle)).toEqual([90, 0, 90]);
  expect(pages).toHaveLength(3);
});
