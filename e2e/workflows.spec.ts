import { readFile } from "node:fs/promises";

import type { Page } from "@playwright/test";

import { makePdf } from "./fixtures";
import { choose, downloadBytes, expectPdfDownload, expectZipDownload, openTool, pdfFile, upload } from "./support/app";
import { addStep } from "./support/states";
import { expect, test } from "./support/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const steps = (page: Page) => page.getByRole("button", { name: /^Tùy chọn của bước/ });
const open = (page: Page) => openTool(page, "workflows", "Quy trình");
const NUMBERS = "Số trang và đầu, chân trang";

async function save(page: Page, name: string) {
  await page.getByRole("textbox", { name: "Tên quy trình" }).fill(name);
  await button(page, "Lưu").click();
  await expect(page.getByText("Đã lưu trên máy này.")).toBeVisible();
}

test("gộp, đánh số rồi giảm dung lượng trong một lần chạy", async ({ page }) => {
  await open(page);
  for (const name of ["Gộp PDF", NUMBERS, "Giảm dung lượng"]) await addStep(page, name);
  await upload(page, [pdfFile("a.pdf", await makePdf(2)), pdfFile("b.pdf", await makePdf(3))]);
  await expect(page.getByText(/^Các tệp được xử lý chung/)).toBeVisible();
  await button(page, "Chạy quy trình").click();
  await expect(page.getByRole("heading", { name: "Đã chạy xong quy trình" })).toBeVisible({ timeout: 30_000 });
  const { download, pages } = await expectPdfDownload(page);
  expect(download.suggestedFilename()).toBe("a_processed.pdf");
  expect(pages).toHaveLength(5);
  expect(pages[4]).toMatch(/5$/);
});

test("lưu trên máy, mở lại sau khi tải lại trang và chạy với nhiều tệp", async ({ page }) => {
  await open(page);
  await addStep(page, NUMBERS);
  await addStep(page, "Tách PDF");
  await save(page, "Tách có số");
  await page.reload();
  await button(page, "Quy trình đã lưu (1)").click();
  await page.getByRole("button", { name: /^Tách có số/ }).click();
  await expect(steps(page)).toHaveCount(2);
  await upload(page, [pdfFile("a.pdf", await makePdf(2)), pdfFile("b.pdf", await makePdf(1))]);
  await button(page, "Chạy quy trình").click();
  await expect(page.getByRole("heading", { name: "Đã xong 2 tệp" })).toBeVisible({ timeout: 30_000 });
  const files = await expectZipDownload(page);
  expect(Object.values(files).map((pages) => pages.length)).toEqual([1, 1, 1]);
});

test("đổi thứ tự, hoàn tác và giải thích bước không khớp", async ({ page }) => {
  await open(page);
  await addStep(page, "Giảm dung lượng");
  await addStep(page, "PDF sang văn bản");
  const names = () => steps(page).evaluateAll((rows) => rows.map((row) => row.getAttribute("aria-label")));
  const before = await names();
  if (page.viewportSize()!.width < 768) {
    await button(page, "Thao tác khác với bước 2").click();
    await page.getByRole("menuitem", { name: "Đưa lên" }).click();
  } else {
    await button(page, "Đưa bước 2 lên").click();
  }
  await expect(page.getByText(/^Bước này không nhận tệp \.txt/)).toBeVisible();
  await button(page, "Hoàn tác").click();
  await expect.poll(names).toEqual(before);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.getByText(/^Bước này không nhận tệp \.txt/)).toBeVisible();
});

test("xuất ra tệp, nhập lại và từ chối tệp đã bị sửa", async ({ page }) => {
  await open(page);
  await addStep(page, "Đổi màu trang");
  if (page.viewportSize()!.width < 1024) await steps(page).click();
  await choose(page, "Đảo màu");
  if (page.viewportSize()!.width < 1024) await page.keyboard.press("Escape");
  await save(page, "Đảo màu");
  await button(page, "Quy trình đã lưu (1)").click();
  const { download, bytes } = await downloadBytes(page, button(page, "Xuất Đảo màu ra tệp"));
  expect(download.suggestedFilename()).toBe("Đảo màu.json");
  await button(page, "Xóa Đảo màu").click();
  await expect(page.getByText("Chưa có quy trình nào được lưu.")).toBeVisible();

  const dialog = page.getByRole("dialog");
  const input = dialog.locator('input[type="file"]');
  const json = (text: string) => ({ name: "a.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await input.setInputFiles(json(bytes.toString().replace('"invert"', '"<script>"')));
  await expect(dialog.getByText(/bị hỏng hoặc đã bị sửa/)).toBeVisible();
  await input.setInputFiles(json(await readFile("package.json", "utf8")));
  await expect(dialog.getByText("Đây không phải tệp quy trình của PDF Tools.")).toBeVisible();
  await input.setInputFiles(json(bytes.toString()));
  await expect(dialog.getByText("Đã nhập 1 quy trình.")).toBeVisible();
  await dialog.getByRole("button", { name: /^Đảo màu/ }).click();
  await expect(page.getByText("Đảo màu", { exact: true }).first()).toBeVisible();
});

test("mở được từ menu và từ trang chủ", async ({ page }) => {
  await openTool(page, "", "Công cụ PDF");
  await expect(page.getByRole("link", { name: /^Quy trình/ }).last()).toBeVisible();
  await page.getByRole("button", { name: /^Menu/ }).click();
  await page.getByRole("menuitem", { name: "Quy trình" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Quy trình" })).toBeVisible();
});
