import { PDFDocument } from "@cantoo/pdf-lib";

import { formPdf, makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { validatePdf } from "./support/validate-pdf";

test("field values stay on the page and the fields are gone", async ({ page }) => {
  const { bytes: source, value } = await formPdf();
  await openTool(page, "flatten", "Cố định nội dung");
  await upload(page, pdfFile("don.pdf", source));
  await page.getByRole("button", { name: "Cố định nội dung", exact: true }).click();
  const { bytes } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getForm().getFields()).toHaveLength(0);
  expect((await validatePdf(bytes)).pages.join("")).toContain(value);
});

test("a file with nothing to flatten says so", async ({ page }) => {
  await openTool(page, "flatten", "Cố định nội dung");
  await upload(page, pdfFile("trong.pdf", await makePdf(1)));
  await page.getByRole("button", { name: "Cố định nội dung", exact: true }).click();
  await expect(page.getByText("Tệp này không có ô điền hay ghi chú thuộc loại đã chọn.")).toBeVisible();
});
