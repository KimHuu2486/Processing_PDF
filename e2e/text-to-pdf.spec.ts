import { PDFDocument } from "@cantoo/pdf-lib";

import { textInputs } from "./fixtures";
import { choose, expectPdfDownload, openTool, upload } from "./support/app";
import { expect, test } from "./support/test";
import { validatePdf } from "./support/validate-pdf";

test("trình bày tệp Markdown và nói rõ phần bị bỏ qua", async ({ page }) => {
  await openTool(page, "text-to-pdf", "Văn bản sang PDF");
  await upload(page, { name: "ghi-chu.md", mimeType: "text/markdown", buffer: textInputs().markdown });
  await expect(page.getByRole("radio", { name: "Markdown" })).toBeChecked();
  await page.getByRole("button", { name: "Tạo PDF" }).click();
  await expect(page.getByText("Ảnh không được đưa vào. Chữ mô tả ảnh được giữ lại.")).toBeVisible({ timeout: 20_000 });
  const { download, bytes } = await expectPdfDownload(page);
  expect(download.suggestedFilename()).toBe("ghi-chu.pdf");
  const [text] = (await validatePdf(bytes)).pages;
  expect(text).toContain("const x = 1;");
  expect(text).not.toMatch(/```|\|---|# /);
  expect(await page.evaluate(() => "__pwned" in window)).toBe(false);
});

test("tạo PDF từ chữ được gõ, trên khổ giấy đã chọn", async ({ page }) => {
  await openTool(page, "text-to-pdf", "Văn bản sang PDF");
  await choose(page, "Dán hoặc gõ");
  const field = page.getByRole("textbox", { name: "Nội dung" });
  await field.pressSequentially("Tiếng Việt: ưỡ ặ đ");
  await expect(field).toHaveValue("Tiếng Việt: ưỡ ặ đ");
  await page.getByRole("button", { name: "Thêm tùy chọn" }).click();
  await choose(page, "Letter");
  await page.getByRole("button", { name: "Tạo PDF" }).click();
  const { download, bytes } = await expectPdfDownload(page);
  expect(download.suggestedFilename()).toBe("Văn bản.pdf");
  expect((await PDFDocument.load(bytes)).getPage(0).getSize()).toEqual({ width: 612, height: 792 });
  expect((await validatePdf(bytes)).pages[0]).toContain("Tiếng Việt: ưỡ ặ đ");
});
