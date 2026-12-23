import type { Page } from "@playwright/test";

import { makeCjkPdf, makeJpxPdf } from "../src/test/pdfFixtures";
import { makePdf } from "./fixtures";
import { MOUNTS } from "./support/mounts";
import { openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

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

test("a swipe over the crop preview scrolls the page", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "needs touch gestures from Chromium");
  await openTool(page, "crop", "Cắt lề PDF");
  await upload(page, pdfFile("crop.pdf", await makePdf(1)));
  const frame = page.getByRole("group", { name: /Khung vùng PDF/ });
  await frame.scrollIntoViewIfNeeded();
  const box = (await frame.boundingBox())!;
  const scrollY = () => page.evaluate(() => window.scrollY);
  const before = await scrollY();
  const x = Math.round(box.x + box.width / 2);
  const startY = 300;
  const session = await page.context().newCDPSession(page);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: startY }] });
  for (let moved = 20; moved <= 200; moved += 20) {
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: startY - moved }] });
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(scrollY).toBeGreaterThan(before + 100);
});
