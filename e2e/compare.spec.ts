import { PDFDocument, rgb } from "@cantoo/pdf-lib";

import { decodeImage } from "../src/test/native";
import { downloadBytes, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

/** Page 1 differs in one word, page 2 is the same. */
async function version(word: string, extraPage = false) {
  const document = await PDFDocument.create();
  const page = document.addPage([300, 400]);
  page.drawText(`Total amount ${word} due`, { x: 30, y: 300, size: 16 });
  page.drawRectangle({ x: 30, y: 40, width: 60, height: 60, color: rgb(0, 0, 1) });
  document.addPage([300, 400]).drawText("Same", { x: 30, y: 300 });
  if (extraPage) document.addPage([300, 400]).drawText("Annex", { x: 30, y: 300 });
  return Buffer.from(await document.save());
}

test("chỉ ra trang, chỗ và chữ khác nhau", async ({ page }) => {
  await openTool(page, "compare", "So sánh PDF");
  await upload(page, pdfFile("cu.pdf", await version("100")));
  await page.getByRole("button", { name: "So sánh", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Thêm một tệp nữa để so sánh.");
  await upload(page, pdfFile("moi.pdf", await version("250", true)));
  await expect(page.getByText(/Bản mới, 3 trang/)).toBeVisible();
  await page.getByRole("button", { name: "So sánh", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "2 trang khác nhau" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("1 trang còn lại giống nhau.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Trang 1.*chữ thay đổi/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("del")).toContainText("100");
  await expect(page.locator("ins")).toContainText("250");

  // The marks lie over the word, not over the blue square further down.
  const pane = page.getByRole("figure").first();
  const canvas = (await pane.locator("canvas").boundingBox())!;
  const marks = pane.locator("div.outline-2");
  await expect(marks.first()).toBeVisible();
  const box = (await marks.first().boundingBox())!;
  const share = (box.y + box.height / 2 - canvas.y) / canvas.height;
  expect(share).toBeGreaterThan(0.18);
  expect(share).toBeLessThan(0.3);

  await page.getByRole("button", { name: /^Trang 3.*chỉ có ở bản mới/ }).click();
  await expect(page.getByText("Bản này không có trang 3.")).toBeVisible();
});

test("tải ảnh trang khác nhau, đổi thứ tự hai bản, và nhận ra hai tệp giống nhau", async ({ page }) => {
  await openTool(page, "compare", "So sánh PDF");
  await upload(page, [pdfFile("a.pdf", await version("100")), pdfFile("b.pdf", await version("250"))]);
  await page.getByRole("button", { name: "Đưa b.pdf lên" }).click();
  await expect(page.locator("li", { hasText: "b.pdf" })).toContainText("Bản cũ");
  await page.getByRole("button", { name: "So sánh", exact: true }).click();
  await expect(page.locator("del")).toContainText("250", { timeout: 20_000 });
  const { download, bytes } = await downloadBytes(page, page.getByRole("link", { name: "Tải xuống", exact: true }));
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  expect((await decodeImage(bytes)).width).toBe(400);

  await page.getByRole("button", { name: "Làm tệp khác" }).click();
  const same = await version("100");
  await upload(page, [pdfFile("a.pdf", same), pdfFile("b.pdf", same)]);
  await page.getByRole("button", { name: "So sánh", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Hai tệp giống nhau" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Tải xuống", exact: true })).toHaveCount(0);
});
