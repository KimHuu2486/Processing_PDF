import { runNative } from "../src/test/native";
import { metadataPdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

const info = async (bytes: Buffer) => (await runNative(new Uint8Array(bytes), "pdfinfo", "-custom", "$file")).stdout
  + (await runNative(new Uint8Array(bytes), "pdfinfo", "$file")).stdout;

test("xem và sửa thông tin, giữ phần không sửa", async ({ page }) => {
  const { bytes: source, title, custom } = await metadataPdf();
  await openTool(page, "metadata", "Thông tin tài liệu");
  await upload(page, pdfFile("bao-cao.pdf", source));
  await expect(page.getByRole("textbox", { name: "Tiêu đề" })).toHaveValue(title);
  await expect(page.getByRole("definition").filter({ hasText: custom.value })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "148 × 210 mm" })).toBeVisible();

  await page.getByRole("button", { name: "Lưu thông tin" }).click();
  await expect(page.getByRole("alert")).toContainText("Hãy sửa ít nhất một thông tin");
  await page.getByRole("textbox", { name: "Tiêu đề" }).fill("Kế hoạch năm tới");
  await page.getByRole("textbox", { name: "Tác giả" }).fill("");
  await page.getByRole("button", { name: "Lưu thông tin" }).click();
  const { download, bytes } = await expectPdfDownload(page);
  expect(download.suggestedFilename()).toBe("bao-cao_details.pdf");
  const result = await info(bytes);
  expect(result).toMatch(/Title:\s+Kế hoạch năm tới/);
  expect(result).not.toContain("Nguyễn Văn Á");
  expect(result).toContain(custom.value);
});

test("xóa tất cả thông tin, kể cả thông tin riêng", async ({ page }) => {
  const { bytes: source, title, custom, xmpToken } = await metadataPdf();
  await openTool(page, "metadata", "Thông tin tài liệu");
  await upload(page, pdfFile("bao-cao.pdf", source));
  await page.getByRole("button", { name: "Xóa tất cả thông tin" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Đã xóa tất cả thông tin" })).toBeVisible();
  const { bytes } = await expectPdfDownload(page);
  const result = await info(bytes);
  for (const secret of [title, custom.value, "Nguyễn Văn Á"]) expect(result).not.toContain(secret);
  expect(bytes.toString("latin1")).not.toContain(xmpToken);

  // Typing afterwards goes back to editing.
  await page.getByRole("textbox", { name: "Tiêu đề" }).fill("Mới");
  await page.getByRole("button", { name: "Lưu thông tin" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Đã lưu thông tin mới" })).toBeVisible();
});
