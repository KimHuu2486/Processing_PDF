import { createCanvas } from "@napi-rs/canvas";
import type { Page } from "@playwright/test";

import { renderPage } from "../src/test/pdfTools";
import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, pngFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { touchDrag } from "./support/touch";
import { validatePdf } from "./support/validate-pdf";

const open = async (page: Page, pages = 2) => {
  await openTool(page, "sign", "Ký PDF");
  await upload(page, pdfFile("hop-dong.pdf", await makePdf(pages)));
  await expect(page.locator("canvas").first()).toBeVisible();
};
const tool = (page: Page, name: string) => page.getByRole("radio", { name, exact: true }).click();
const choose = (page: Page, name: string) => page.getByRole("dialog").locator("label").filter({ hasText: new RegExp(`^${name}$`) }).click();
const placeOnPage = (page: Page) => page.getByRole("button", { name: "Đặt lên trang" }).click();
const sign = async (page: Page) => {
  await page.getByRole("button", { name: "Ký PDF", exact: true }).click();
  return Buffer.from((await expectPdfDownload(page)).bytes);
};
const isInk = ([r, g, b]: [number, number, number]) => r + g + b < 380;

/** Width of the first page of the fixture, in points. */
const PAGE_WIDTH = 420;

/** Where an object lies on the first page, in points. */
async function placeOf(page: Page, name: string) {
  const layer = (await page.locator("[data-page-objects]").boundingBox())!;
  const box = (await page.getByRole("button", { name, exact: true }).boundingBox())!;
  const scale = PAGE_WIDTH / layer.width;
  return {
    left: (box.x - layer.x) * scale, right: (box.x + box.width - layer.x) * scale,
    top: (box.y - layer.y) * scale, bottom: (box.y + box.height - layer.y) * scale,
  };
}

/** Ink in the middle part of a page, where the fixture has no text. */
async function expectInkAt(bytes: Buffer, page: number, place: Awaited<ReturnType<typeof placeOf>>) {
  const raster = await renderPage(bytes, page);
  const [width, height] = [raster.width, raster.height];
  let [left, right, top, bottom] = [width, 0, height, 0];
  for (let y = Math.round(height * 0.3); y < height * 0.95; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isInk(raster.at(x, y))) continue;
      [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
    }
  }
  expect(Math.abs(left - place.left)).toBeLessThan(5);
  expect(Math.abs(right - place.right)).toBeLessThan(5);
  expect(Math.abs(top - place.top)).toBeLessThan(5);
  expect(Math.abs(bottom - place.bottom)).toBeLessThan(5);
}

test("a drawn signature lands where it was placed, on every page", async ({ page, isMobile, browserName }) => {
  await open(page);
  await tool(page, "Chữ ký");
  const pad = (await page.getByRole("img", { name: "Khung vẽ chữ ký" }).boundingBox())!;
  const at = (x: number, y: number) => ({ x: Math.round(pad.x + x), y: Math.round(pad.y + y) });
  if (isMobile && browserName === "chromium") await touchDrag(page, at(40, 130), at(240, 60));
  else {
    await page.mouse.move(at(40, 130).x, at(40, 130).y);
    await page.mouse.down();
    await page.mouse.move(at(120, 40).x, at(120, 40).y, { steps: 5 });
    await page.mouse.move(at(240, 60).x, at(240, 60).y, { steps: 5 });
    await page.mouse.up();
  }
  await placeOnPage(page);
  const object = page.getByRole("button", { name: "Chữ ký 1" });
  await expect(object).toBeFocused();
  for (let presses = 0; presses < 6; presses += 1) await page.keyboard.press("Shift+ArrowDown");
  await page.getByRole("button", { name: "Thêm vào mọi trang" }).click();
  const place = await placeOf(page, "Chữ ký 1");
  const bytes = await sign(page);
  await validatePdf(bytes);
  await expectInkAt(bytes, 1, place);
  await expectInkAt(bytes, 2, place);
});

test("a date and text are written as text", async ({ page }) => {
  await open(page, 1);
  await tool(page, "Ngày");
  await expect(page.getByRole("textbox", { name: "Nội dung" })).toHaveValue(/^\d\d\/\d\d\/\d{4}$/);
  const date = await page.getByRole("textbox", { name: "Nội dung" }).inputValue();
  await tool(page, "Chữ");
  await expect(page.getByRole("textbox", { name: "Nội dung" })).toBeFocused();
  await page.keyboard.type("Đại diện bên B");
  const { pages } = await validatePdf(await sign(page));
  expect(pages[0].normalize("NFC")).toContain(date);
  expect(pages[0].normalize("NFC")).toContain("Đại diện bên B");
});

test("a photo of a signature loses its paper", async ({ page }) => {
  const photo = createCanvas(400, 300);
  const context = photo.getContext("2d");
  context.fillStyle = "#c9c4ba";
  context.fillRect(0, 0, 400, 300);
  context.fillStyle = "#14213d";
  context.fillRect(100, 120, 200, 40);
  await open(page, 1);
  await tool(page, "Chữ ký");
  await choose(page, "Ảnh");
  await page.getByRole("dialog").locator('input[type="file"]').setInputFiles(pngFile("chu-ky.png", photo.toBuffer("image/png")));
  await expect(page.getByRole("img", { name: "Xem trước chữ ký" })).toBeVisible();
  await placeOnPage(page);
  const place = await placeOf(page, "Chữ ký 1");
  // Cut to the ink: 200 by 40.
  expect((place.right - place.left) / (place.bottom - place.top)).toBeCloseTo(5, 0);
  await expectInkAt(await sign(page), 1, place);
});

test("a signature is stored only on request, and can be deleted", async ({ page }) => {
  const stored = () => page.evaluate(() => localStorage.getItem("pdf-tools.signatures"));
  const type = async () => {
    await tool(page, "Chữ ký");
    await choose(page, "Gõ");
    await page.getByRole("textbox", { name: "Họ tên" }).fill("Trần Thị Ánh");
  };
  await open(page, 1);
  await type();
  await placeOnPage(page);
  await expect(page.getByRole("button", { name: "Chữ ký 1" })).toBeVisible();
  expect(await stored()).toBeNull();
  await type();
  await page.getByText("Lưu chữ ký này trên máy này").click();
  await placeOnPage(page);
  await expect.poll(stored).toContain("data:image/png");

  await page.goto("about:blank");
  await open(page, 1);
  await tool(page, "Chữ ký");
  await page.getByRole("button", { name: "Dùng chữ ký đã lưu 1" }).click();
  const place = await placeOf(page, "Chữ ký 1");
  await expectInkAt(await sign(page), 1, place);
  await tool(page, "Chữ ký");
  await page.getByRole("button", { name: "Xóa chữ ký đã lưu 1" }).click();
  await expect(page.getByText("Chữ ký đã lưu trên máy này")).toHaveCount(0);
  expect(await stored()).toBeNull();
});
