import { unzipSync } from "fflate";

import { runNative } from "../src/test/native";
import { attachmentPdf, textPdf } from "./fixtures";
import { downloadBytes, expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("lưu từng tệp đính kèm và lưu tất cả", async ({ page }) => {
  const { bytes: source, attachments } = await attachmentPdf();
  await openTool(page, "attachments", "Tệp đính kèm");
  await upload(page, pdfFile("ho-so.pdf", source));
  const one = await downloadBytes(page, page.getByRole("link", { name: "Lưu Báo cáo quý 4.csv" }));
  expect(one.download.suggestedFilename()).toBe("Báo cáo quý 4.csv");
  expect(one.bytes.toString()).toBe("a,b\n=1+1,2\n");
  const { bytes } = await downloadBytes(page, page.getByRole("button", { name: "Lưu tất cả (ZIP)" }));
  const files = unzipSync(new Uint8Array(bytes));
  expect(Object.keys(files)).toHaveLength(attachments.length);
  for (const name of Object.keys(files)) expect(name).not.toMatch(/[/\\]/);
  expect(Buffer.from(files["blob.bin"]).equals(attachments.find(({ name }) => name === "blob.bin")!.data)).toBe(true);
});

test("đính kèm tệp vào một PDF chưa có tệp nào", async ({ page }) => {
  await openTool(page, "attachments", "Tệp đính kèm");
  await upload(page, pdfFile("ho-so.pdf", (await textPdf()).bytes));
  await expect(page.getByText("Tệp PDF này không có tệp đính kèm.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Đính kèm vào PDF" })).toHaveCount(0);
  const content = Buffer.from("Số liệu,1\n");
  await upload(page, [
    { name: "số liệu.csv", mimeType: "text/csv", buffer: content },
    { name: "thua.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
  ]);
  await page.locator("li", { hasText: "thua.txt" }).getByRole("button").last().click();
  const menuItem = page.getByRole("menuitem", { name: /^(Xóa|Bỏ)/ });
  if (await menuItem.isVisible()) await menuItem.click();
  await expect(page.getByText("thua.txt")).toHaveCount(0);
  await page.getByRole("button", { name: "Đính kèm vào PDF" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Đã đính kèm 1 tệp" })).toBeVisible({ timeout: 20_000 });
  const { bytes } = await expectPdfDownload(page);
  const { stdout, outputs } = await runNative(new Uint8Array(bytes), "pdfdetach", "-saveall", "-o", "$dir", "$file");
  expect(stdout).toBeDefined();
  expect([...outputs.values()].map(String)).toEqual([content.toString()]);
});
