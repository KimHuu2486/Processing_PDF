import type { Page } from "@playwright/test";

import { makeCjkPdf, makeJpxPdf } from "../src/test/pdfFixtures";
import { makePdf } from "./fixtures";
import { MOUNTS } from "./support/mounts";
import { openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { touchDrag } from "./support/touch";

/** RGB of the pixel in the middle of the first page preview. */
function centerPixel(page: Page) {
  return page.locator("canvas").first().evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const { data } = canvas.getContext("2d")!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1);
    return [...data].slice(0, 3);
  });
}

for (const mount of MOUNTS) {
  test(`JPEG 2000 images show in previews under ${mount}`, async ({ page }) => {
    await page.goto(`${mount}#/split`);
    await upload(page, pdfFile("jpx.pdf", Buffer.from(makeJpxPdf())));
    await expect.poll(async () => {
      const [red, green, blue] = await centerPixel(page);
      return red < 30 && Math.abs(green - 160) < 30 && blue < 30;
    }).toBe(true);
  });
}

test("text in a CJK font that is not embedded shows in previews", async ({ page }) => {
  const cMap = page.waitForResponse(/\/pdfjs\/[\d.]+\/cmaps\/UniGB-UCS2-H\.bcmap$/);
  await openTool(page, "split", "Tách PDF");
  await upload(page, pdfFile("cjk.pdf", Buffer.from(makeCjkPdf())));
  expect((await cMap).status()).toBe(200);
  await expect
    .poll(() =>
      page.locator("canvas").first().evaluate((element) => {
        const canvas = element as HTMLCanvasElement;
        const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
        return data.some((value, index) => index % 4 === 0 && data[index + 3] > 0 && value < 100);
      }),
    )
    .toBe(true);
});

test("the language switch translates the open tool and is remembered", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Merge PDF" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Merge PDF" })).toBeVisible();
});

test("a swipe over the crop frame scrolls the page behind it", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "needs touch gestures from Chromium");
  await openTool(page, "crop", "Cắt lề PDF");
  await upload(page, pdfFile("crop.pdf", await makePdf(1)));
  // Short enough that the page is taller than its area.
  await page.setViewportSize({ width: 412, height: 560 });
  const canvasArea = page.getByRole("region", { name: "Trang 1 trên 1" });
  const frame = page.getByRole("group", { name: /^Khung giữ lại/ });
  await expect(frame).toBeVisible();
  const box = (await canvasArea.boundingBox())!;
  const middle = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height - 20) };
  await touchDrag(page, middle, { x: middle.x, y: middle.y - 200 });
  await expect.poll(() => canvasArea.evaluate((element) => element.scrollTop)).toBeGreaterThan(100);
});
