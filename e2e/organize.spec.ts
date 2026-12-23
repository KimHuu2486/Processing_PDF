import { PDFDocument } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, togglePage, upload } from "./support/app";
import { expect, test } from "./support/test";
import { center, touchDrag } from "./support/touch";

/** The pages by their number in the file, in the order on screen. */
const order = (page: Page) =>
  page.getByRole("option").evaluateAll((tiles) =>
    tiles.map((tile) => {
      const label = tile.getAttribute("aria-label")!;
      return Number(/gốc là trang (\d+)/.exec(label)?.[1] ?? /\d+/.exec(label)![0]);
    }),
  );

async function open(page: Page, pages: number) {
  await openTool(page, "organize", "Sắp xếp trang");
  await upload(page, pdfFile("sap-xep.pdf", await makePdf(pages)));
  await expect(page.getByRole("option")).toHaveCount(pages, { timeout: 20_000 });
}

const action = (page: Page, name: string | RegExp) =>
  page.getByRole("toolbar", { name: "Thao tác với trang" }).getByRole("button", { name }).click();

test("sắp xếp hỗ trợ xoay, xóa và di chuyển không cần kéo thả", async ({ page }) => {
  await open(page, 3);
  await togglePage(page, 2);
  await action(page, "Di chuyển");
  await page.getByRole("dialog").getByRole("button", { name: "Đầu" }).click();
  await expect.poll(() => order(page)).toEqual([2, 1, 3]);
  await action(page, /^Bỏ chọn/);
  await togglePage(page, 2);
  await action(page, "Xoay");
  await action(page, /^Bỏ chọn/);
  await togglePage(page, 3);
  await action(page, "Xóa");
  await page.getByRole("button", { name: "Lưu PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  const output = await PDFDocument.load(bytes);
  expect(output.getPages().map((pdfPage) => pdfPage.getSize())).toEqual([
    { width: 430, height: 605 },
    { width: 420, height: 595 },
  ]);
  expect(output.getPages().map((pdfPage) => pdfPage.getRotation().angle)).toEqual([0, 90]);
});

test("blank pages go where the user puts them, and the order can be reversed", async ({ page }) => {
  await open(page, 3);
  await togglePage(page, 1);
  await action(page, "Chèn");
  const dialog = page.getByRole("dialog", { name: "Chèn trang trắng" });
  await dialog.getByRole("spinbutton", { name: "Số trang trắng" }).fill("2");
  await dialog.getByRole("button", { name: "Chèn trang trắng" }).click();
  await expect(page.getByRole("option", { name: /trắng$/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Thao tác khác" }).click();
  await page.getByRole("menuitem", { name: "Đảo ngược thứ tự" }).click();
  await page.getByRole("button", { name: "Lưu PDF" }).click();
  const { pages, bytes } = await expectPdfDownload(page);
  expect(pages).toEqual(["Trang thu 3", "Trang thu 2", "", "", "Trang thu 1"]);
  // A blank page has the size of the page in front of it.
  expect((await PDFDocument.load(bytes)).getPage(2).getSize()).toEqual({ width: 420, height: 595 });
});

test("pages can be reordered with the keyboard and undone", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a keyboard");
  await open(page, 3);
  await page.getByRole("option").first().focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect.poll(() => order(page)).toEqual([2, 1, 3]);
  await expect(page.getByRole("option", { name: /^Trang 2 trên 3/ })).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect.poll(() => order(page)).toEqual([1, 2, 3]);
});

test("pages can be dragged with the mouse", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a mouse");
  await open(page, 3);
  const tiles = page.getByRole("option");
  const from = center((await tiles.nth(0).boundingBox())!);
  const box = (await tiles.nth(2).boundingBox())!;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y, { steps: 4 });
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => order(page)).toEqual([2, 3, 1]);
});

test("pages can be dragged with a finger after a hold", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "needs touch gestures from Chromium");
  await open(page, 3);
  const tiles = page.getByRole("option");
  const box = (await tiles.nth(1).boundingBox())!;
  await touchDrag(
    page,
    center((await tiles.nth(0).boundingBox())!),
    { x: Math.round(box.x + box.width - 4), y: Math.round(box.y + box.height / 2) },
    { holdMs: 600 },
  );
  await expect.poll(() => order(page)).toEqual([2, 1, 3]);
});
