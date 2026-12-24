import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument, PDFName } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";

import { renderPage } from "../src/test/pdfTools";
import { makePdf, mixedGeometryPdf, navigationPdf, textPdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, pngFile, upload } from "./support/app";
import { screenDifference } from "./support/compare";
import { drawOnPage } from "./support/states";
import { expect, test } from "./support/test";
import { center, touchDrag } from "./support/touch";

const open = async (page: Page, bytes: Buffer, route = "edit") => {
  await openTool(page, route, "Sửa PDF");
  await upload(page, pdfFile("tai-lieu.pdf", bytes));
  await expect(page.locator("canvas").first()).toBeVisible();
};
/** Phones keep the last tools in a menu. */
const tool = async (page: Page, name: string) => {
  const direct = page.getByRole("radio", { name, exact: true });
  if (await direct.isVisible()) return direct.click();
  await page.getByRole("button", { name: "Thao tác khác", exact: true }).last().click();
  await page.getByRole("menuitem", { name }).click();
};
const shape = async (page: Page, name: string) => {
  await tool(page, "Hình");
  await page.getByRole("button", { name: /Loại hình/ }).click();
  await page.getByRole("option", { name }).click();
};
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Lưu PDF", exact: true }).click();
  const { bytes, pages } = await expectPdfDownload(page);
  return { bytes, pages: pages.map((text) => text.normalize("NFC")) };
};
const picture = () => {
  const canvas = createCanvas(200, 100);
  const context = canvas.getContext("2d");
  context.fillStyle = "#0a8f3c";
  context.fillRect(0, 0, 200, 100);
  return pngFile("anh.png", canvas.toBuffer("image/png"));
};
const isRed = ([r, g, b]: [number, number, number]) => r > 170 && g < 90 && b < 90;
const isGreen = ([r, g, b]: [number, number, number]) => g > 110 && r < 60 && b < 110;

test("what is added looks the same in the file as on screen", async ({ page, isMobile, browserName }) => {
  await open(page, await makePdf(1));
  // The whole page has to be in view for its picture.
  if (!isMobile) await page.getByRole("button", { name: "Thu nhỏ" }).click();
  await tool(page, "Hình");
  await drawOnPage(page, [0.1, 0.3, 0.4, 0.4]);
  await shape(page, "Mũi tên");
  await drawOnPage(page, [0.8, 0.6, 0.5, 0.45]);
  await expect(page.getByRole("button", { name: "Mũi tên 1" })).toBeVisible();
  await tool(page, "Ảnh");
  await page.locator('input[type="file"][accept*="png"]').setInputFiles(picture());
  await expect(page.getByRole("button", { name: "Ảnh 1" })).toBeVisible();
  await tool(page, "Chữ");
  await drawOnPage(page, [0.1, 0.7, 0.5, 0.75]);
  await page.getByRole("textbox", { name: "Nội dung" }).fill("Kính gửi Quý khách hàng, đây là đoạn chữ dài tự xuống dòng.\nDòng riêng");
  const { bytes, pages } = await save(page);
  expect(pages[0].replace(/\s+/g, " ")).toContain("Kính gửi Quý khách hàng, đây là đoạn chữ dài tự xuống dòng. Dòng riêng");
  const raster = await renderPage(bytes);
  expect(raster.boundsOf(isGreen)).not.toBeNull();
  expect(isRed(raster.at(43, 200))).toBe(true);
  if (browserName === "chromium" && !isMobile) expect(await screenDifference(page, bytes, 420)).toBeLessThan(30);
});

test("replaces a line of text in its place, and says that the old one stays", async ({ page }) => {
  await open(page, (await textPdf({ seed: 1 })).bytes);
  await tool(page, "Thay chữ");
  await expect(page.getByText(/Chữ cũ vẫn còn trong tệp bên dưới/).first()).toBeVisible();
  const line = page.getByRole("button", { name: /^Thay dòng: / }).first();
  const old = (await line.getAttribute("aria-label"))!.replace("Thay dòng: ", "");
  const box = center((await line.boundingBox())!);
  await page.mouse.click(box.x, box.y);
  const field = page.getByRole("textbox", { name: "Nội dung" });
  await expect(field).toHaveValue(old);
  await expect(field).toBeFocused();
  await page.keyboard.type("Nội dung đã thay");
  await expect(field).toHaveValue("Nội dung đã thay");
  const { pages } = await save(page);
  expect(pages[0].replace(/\s+/g, " ")).toContain("Nội dung đã thay");
  // The note on screen is true: the old text can still be found.
  expect(pages[0].replace(/\s+/g, "")).toContain(old.replace(/\s+/g, ""));
});

test("adds, changes and removes links", async ({ page }) => {
  const { bytes: source } = await navigationPdf();
  await open(page, source, "edit?tool=link");
  await drawOnPage(page, [0.2, 0.6, 0.6, 0.65]);
  await page.getByRole("textbox", { name: "Địa chỉ web" }).fill("vidu.vn/hop-dong");
  const existing = page.getByRole("button", { name: /^Liên kết đến (http|trang)/ });
  await expect(existing.first()).toBeVisible();
  const before = await existing.count();
  await existing.first().focus();
  await page.keyboard.press("Delete");
  await expect(existing).toHaveCount(before - 1);
  const { bytes } = await save(page);
  const document = await PDFDocument.load(bytes);
  const found = document.getPage(0).node.Annots()!.asArray().map((ref) => document.context.lookup(ref)!.toString());
  const count = async (pdf: Uint8Array) => (await PDFDocument.load(pdf)).getPage(0).node.Annots()!.size();
  expect(found.some((annotation) => annotation.includes("(https://vidu.vn/hop-dong)"))).toBe(true);
  // One more and one less; everything else is kept.
  expect(await count(bytes)).toBe(await count(source));
  expect(document.catalog.has(PDFName.of("Outlines"))).toBe(true);
});

test("places objects as shown on turned and cropped pages", async ({ page }) => {
  const { bytes: source } = await mixedGeometryPdf();
  const count = (await PDFDocument.load(source)).getPageCount();
  await open(page, source);
  for (let index = 0; index < count; index += 1) {
    if (index > 0) await page.getByRole("button", { name: "Trang sau" }).click();
    await expect(page.getByRole("region", { name: new RegExp(`^Trang ${index + 1} `) })).toBeVisible();
    await page.waitForTimeout(100);
    await tool(page, "Hình");
    await drawOnPage(page, [0.3, 0.3, 0.6, 0.5]);
    await expect(page.locator("[data-object]")).toHaveCount(1);
  }
  const { bytes } = await save(page);
  for (let index = 1; index <= count; index += 1) {
    const raster = await renderPage(bytes, index);
    const red = raster.boundsOf(isRed)!;
    expect(Math.abs(red.left / raster.width - 0.3), `page ${index}`).toBeLessThan(0.02);
    expect(Math.abs(red.bottom / raster.height - 0.5), `page ${index}`).toBeLessThan(0.02);
  }
});

test("everything works from the keyboard, with undo", async ({ page, isMobile }) => {
  test.skip(isMobile, "no keyboard");
  await open(page, await makePdf(2));
  await tool(page, "Hình");
  await page.getByRole("button", { name: "Thêm vào giữa trang" }).focus();
  await page.keyboard.press("Enter");
  const object = page.getByRole("button", { name: "Hình chữ nhật 1" });
  await expect(object).toBeFocused();
  const place = async () => (await object.boundingBox())!;
  const start = await place();
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Alt+Shift+ArrowDown");
  const moved = await place();
  expect(moved.x).toBeLessThan(start.x - 10);
  expect(moved.height).toBeGreaterThan(start.height + 10);
  await page.keyboard.press("Delete");
  await expect(object).toHaveCount(0);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(object).toBeVisible();
});

test("asks before unsaved work is lost", async ({ page }) => {
  await open(page, await makePdf(1));
  await tool(page, "Hình");
  await page.getByRole("button", { name: "Thêm vào giữa trang" }).click();
  await page.evaluate(() => { window.location.hash = "#/merge"; });
  await expect(page.getByRole("alertdialog")).toBeVisible();
});

test("a finger draws with a tool and scrolls without one", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "needs touch");
  await open(page, await makePdf(1));
  const layer = page.locator("[data-page-objects]");
  const at = async (x: number, y: number) => {
    const box = (await layer.boundingBox())!;
    return { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y) };
  };
  await tool(page, "Hình");
  await touchDrag(page, await at(0.2, 0.2), await at(0.6, 0.4));
  await expect(page.locator("[data-object]")).toHaveCount(1);
  const region = page.getByRole("region", { name: /^Trang 1/ });
  const from = await at(0.9, 0.5);
  await touchDrag(page, from, { x: from.x, y: from.y - 120 });
  await expect.poll(() => region.evaluate((element) => element.scrollTop)).toBeGreaterThan(20);
  await expect(page.locator("[data-object]")).toHaveCount(1);
});
