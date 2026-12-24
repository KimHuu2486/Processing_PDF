import { PDFDocument, rgb } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openSettings, openTool, pdfFile, togglePage, upload } from "./support/app";
import { expect, test } from "./support/test";

test("the selected pages are left out", async ({ page }) => {
  await openTool(page, "remove-pages", "Xóa trang");
  await upload(page, pdfFile("nguon.pdf", await makePdf(3)));
  await togglePage(page, 2);
  await page.getByRole("button", { name: "Xóa 1 trang" }).click();
  expect((await expectPdfDownload(page)).pages).toEqual(["Trang thu 1", "Trang thu 3"]);
});

test("blank pages are suggested, and the user corrects the selection", async ({ page }) => {
  // Pages 2 and 4 are blank; page 5 has only a page number.
  const document = await PDFDocument.create();
  for (const text of ["Noi dung mot hai ba", "", "Noi dung bon nam sau", "", "5"]) {
    const added = document.addPage([595, 842]);
    if (text) added.drawText(text, { x: 60, y: 700, size: text.length > 1 ? 20 : 11, color: rgb(0, 0, 0) });
  }
  await openTool(page, "remove-pages", "Xóa trang");
  await upload(page, pdfFile("quet.pdf", Buffer.from(await document.save())));
  await page.getByRole("button", { name: "Tìm trang trắng" }).click();
  await expect(page.getByText("Đã chọn 2 trang trắng. Kiểm tra lại trước khi xóa.")).toBeVisible({ timeout: 20_000 });
  const closeSettings = await openSettings(page);
  await page.locator("label").filter({ hasText: "Tìm cả trang gần như trắng" }).click();
  await closeSettings();
  await expect(page.getByRole("option", { selected: true })).toHaveCount(3);
  await togglePage(page, 4);
  await page.getByRole("button", { name: "Xóa 2 trang" }).click();
  expect((await expectPdfDownload(page)).pages).toEqual(["Noi dung mot hai ba", "Noi dung bon nam sau", ""]);
});
