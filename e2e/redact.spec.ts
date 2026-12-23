import type { Page } from "@playwright/test";

import { findLeaks } from "../src/test/leaks";
import { makePdf, sensitivePdf, textPdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { drawOnPage } from "./support/states";
import { expect, test } from "./support/test";
import { touchDrag } from "./support/touch";
import { validatePdf } from "./support/validate-pdf";

const open = async (page: Page, bytes: Buffer) => {
  await openTool(page, "redact", "Che và xóa nội dung");
  await upload(page, pdfFile("ho-so.pdf", bytes));
  await expect(page.locator("canvas").first()).toBeVisible();
};
const confirm = async (page: Page, count: number) => {
  await page.getByRole("button", { name: `Xóa vĩnh viễn ${count} vùng`, exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Xóa vĩnh viễn", exact: true }).click();
};
const search = async (page: Page, text: string) => {
  await page.getByRole("radio", { name: "Tìm chữ" }).click();
  await page.getByRole("textbox", { name: "Chữ cần tìm" }).fill(text);
  await page.getByRole("button", { name: "Đánh dấu mọi chỗ" }).click();
};

test("marked content is gone from every part of the file", async ({ page }) => {
  const { bytes: source, token } = await sensitivePdf();
  await open(page, source);
  await search(page, token);
  await expect(page.getByText(/^Đã đánh dấu \d chỗ/)).toBeVisible();
  // The same words in a picture have to be marked by hand: 295 to 259 points from the top.
  await drawOnPage(page, [0.05, 0.42, 0.95, 0.52]);
  // The value of the form field lies in the middle between the two.
  await drawOnPage(page, [0.05, 0.27, 0.95, 0.35]);
  const button = page.getByRole("button", { name: /^Xóa vĩnh viễn \d+ vùng$/ });
  await confirm(page, Number(/\d+/.exec((await button.textContent())!)![0]));
  await expect(page.getByText(/Hãy mở tệp mới và kiểm tra từng trang/)).toBeVisible();
  await expect(page.getByText(/Trang 1 đã thành ảnh/)).toBeVisible();
  const { bytes } = await expectPdfDownload(page);
  expect(await findLeaks(bytes, [token])).toEqual([]);
});

test("a search marks a text on all pages and leaves the other pages alone", async ({ page }) => {
  const { bytes: source, tokens } = await textPdf({ pages: 3 });
  await open(page, source);
  await search(page, tokens[1].toLowerCase());
  await expect(page.getByText("Đã đánh dấu 1 chỗ. Hãy xem lại từng trang.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Trang 2 trên 3" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Vùng 1" })).toBeVisible();
  await confirm(page, 1);
  const { bytes } = await expectPdfDownload(page);
  const { pages } = await validatePdf(bytes);
  expect(pages[0]).toContain(tokens[0]);
  expect(pages[1].trim()).toBe("");
  expect(pages[2]).toContain(tokens[2]);
  expect(await findLeaks(bytes, [tokens[1]])).toEqual([]);
});

test("areas can be drawn, moved, resized, removed and brought back", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a mouse");
  await open(page, await makePdf(2));
  await drawOnPage(page, [0.2, 0.2, 0.5, 0.4]);
  const area = page.getByRole("button", { name: "Vùng 1" });
  const before = (await area.boundingBox())!;
  await expect(area).toBeFocused();
  await page.mouse.move(before.x + 30, before.y + 30);
  await page.mouse.down();
  await page.mouse.move(before.x + 70, before.y + 50, { steps: 4 });
  await page.mouse.up();
  const moved = (await area.boundingBox())!;
  expect(moved.x - before.x).toBeCloseTo(40, 0);
  expect(moved.y - before.y).toBeCloseTo(20, 0);
  await page.mouse.move(moved.x + moved.width, moved.y + moved.height);
  await page.mouse.down();
  await page.mouse.move(moved.x + moved.width + 25, moved.y + moved.height + 35, { steps: 4 });
  await page.mouse.up();
  const resized = (await area.boundingBox())!;
  expect(resized.width - moved.width).toBeCloseTo(25, 0);
  expect(resized.height - moved.height).toBeCloseTo(35, 0);
  await page.keyboard.press("Delete");
  await expect(area).toHaveCount(0);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  expect((await area.boundingBox())!.width).toBeCloseTo(resized.width, 0);
});

test("a finger draws while marking, and scrolls otherwise", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "needs touch gestures from Chromium");
  await open(page, await makePdf(1));
  const region = page.getByRole("region", { name: "Trang 1 trên 1" });
  const layer = page.locator("[data-page-objects]");
  await expect(layer).toBeVisible();
  const box = (await layer.boundingBox())!;
  const at = (x: number, y: number) => ({ x: Math.round(box.x + x), y: Math.round(box.y + y) });
  await touchDrag(page, at(60, 60), at(200, 140));
  const area = page.getByRole("button", { name: "Vùng 1" });
  await expect(area).toBeVisible();
  expect((await area.boundingBox())!.width).toBeCloseTo(140, -1);
  await page.getByRole("radio", { name: "Chọn" }).click();
  await area.press("Escape");
  await page.setViewportSize({ width: 390, height: 500 });
  const visible = (await region.boundingBox())!;
  const from = { x: Math.round(visible.x + 200), y: Math.round(visible.y + visible.height - 15) };
  await touchDrag(page, from, { x: from.x, y: Math.round(visible.y + 10) });
  await expect.poll(() => region.evaluate((element) => element.scrollTop)).toBeGreaterThan(40);
  await expect(page.getByRole("button", { name: /^Vùng/ })).toHaveCount(1);
});
