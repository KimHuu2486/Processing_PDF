import { PDFDocument } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("sắp xếp hỗ trợ xoay, xóa và nút di chuyển thay cho kéo thả", async ({
  page,
}) => {
  await openTool(page, "organize", "Sắp xếp PDF");
  await upload(page, pdfFile("sap-xep.pdf", await makePdf(3)));
  await expect(
    page.getByRole("button", { name: "Xoay trang 1 sang phải" }),
  ).toBeVisible({ timeout: 20_000 });
  await page
    .getByRole("button", { name: "Di chuyển trang gốc 2 về trước" })
    .click();
  await page.getByRole("button", { name: "Xoay trang 1 sang phải" }).click();
  await page.getByRole("button", { name: "Xóa trang 3" }).click();
  await page
    .getByRole("button", { name: "Tạo PDF đã sắp xếp" })
    .click();
  const { bytes } = await expectPdfDownload(page);
  const output = await PDFDocument.load(bytes);
  expect(output.getPages().map((pdfPage) => pdfPage.getSize())).toEqual([
    { width: 430, height: 605 },
    { width: 420, height: 595 },
  ]);
  expect(
    output.getPages().map((pdfPage) => pdfPage.getRotation().angle),
  ).toEqual([0, 90]);
});
