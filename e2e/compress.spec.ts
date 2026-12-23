import { PDFDocument } from "@cantoo/pdf-lib";

import { encodeJpeg, textPdf } from "./fixtures";
import { choose, expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { validatePdf } from "./support/validate-pdf";

async function photoPdf() {
  const document = await PDFDocument.create();
  const jpeg = encodeJpeg(1200, 1200, 3, (x, y) => [(x * 37) % 200, (y * 53) % 200, (x * y) % 200]);
  const page = document.addPage([300, 300]);
  page.drawImage(await document.embedJpg(jpeg), { x: 0, y: 0, width: 288, height: 260 });
  page.drawText("Photo page", { x: 20, y: 275, size: 14 });
  return Buffer.from(await document.save());
}

test("giảm dung lượng tệp có ảnh và giữ nguyên chữ", async ({ page }) => {
  const source = await photoPdf();
  await openTool(page, "compress", "Giảm dung lượng");
  await upload(page, pdfFile("anh.pdf", source));
  await choose(page, "Mạnh");
  await page.getByRole("button", { name: "Giảm dung lượng" }).click();
  await expect(page.getByRole("heading", { level: 2, name: /^Giảm từ .* xuống/ })).toBeVisible({ timeout: 30_000 });
  const { download, bytes } = await expectPdfDownload(page);
  expect(download.suggestedFilename()).toBe("anh_compressed.pdf");
  expect(bytes.length).toBeLessThan(source.length / 2);
  expect((await validatePdf(bytes)).pages[0]).toContain("Photo page");
});

test("nói rõ khi tệp không nhỏ hơn được và trả lại bản gốc", async ({ page }) => {
  // Compressed once by the app itself, so a second time gains nothing.
  await openTool(page, "compress", "Giảm dung lượng");
  await upload(page, pdfFile("chu.pdf", (await textPdf()).bytes));
  await page.getByRole("button", { name: "Giảm dung lượng" }).click();
  const first = await expectPdfDownload(page);
  await page.getByRole("button", { name: "Làm tệp khác" }).click();
  await upload(page, pdfFile("chu2.pdf", first.bytes));
  await page.getByRole("button", { name: "Giảm dung lượng" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Không giảm thêm được" })).toBeVisible();
  await expect(page.getByText("Tệp này đã được nén tốt. Bản gốc được giữ nguyên.")).toBeVisible();
  expect((await expectPdfDownload(page)).bytes.equals(first.bytes)).toBe(true);
});
