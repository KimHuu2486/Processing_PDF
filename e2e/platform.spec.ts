import type { Page } from "@playwright/test";

import { makeCjkPdf, makeJpxPdf } from "../src/test/pdfFixtures";
import { imagePdf, makePdf } from "./fixtures";
import { MOUNTS } from "./support/mounts";
import { expectPdfDownload, expectZipDownload, openTool, pdfFile, upload } from "./support/app";
import { load, routes, run } from "./support/states";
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

for (const route of routes.filter(({ loaded }) => loaded)) {
  test(`${route.route} works offline once it is open`, async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "Chromium is enough to show that nothing is fetched later");
    await openTool(page, route.route, route.title);
    // A workflow loads its steps when they are added. Without the service worker that needs a network.
    const { before, ...loaded } = route.loaded!;
    await before?.(page);
    await page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await load(page, { ...route, loaded });
    await run(page, route);
    if (route.route === "split") await expectZipDownload(page);
    else if (!route.loaded!.result && !route.loaded!.hasNoResult) await expectPdfDownload(page, route.loaded);
  });
}

for (const { route, title, mode, action, done } of [
  { route: "page-colors", title: "Màu trang", mode: /^Đảo/, action: "Đổi màu trang", done: /^Đã đổi màu/ },
  { route: "pdf-to-images", title: "PDF sang ảnh", mode: /^Ảnh có trong tệp$/, action: "Lấy ảnh", done: /^Đã lấy \d+ ảnh/ },
]) {
  test(`${route} can change to its other operation offline`, async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "Chromium is enough to show that nothing is fetched later");
    await openTool(page, route, title);
    await page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await upload(page, pdfFile("a.pdf", (await imagePdf()).bytes));
    await page.locator("label").filter({ hasText: mode }).first().click();
    await page.getByRole("button", { name: action, exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: done })).toBeVisible({ timeout: 20_000 });
  });
}

test("the language switch keeps the open file and its edits on full-screen tools", async ({ page }) => {
  await openTool(page, "organize", "Sắp xếp trang");
  await upload(page, pdfFile("trang.pdf", await makePdf(3)));
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: "Xoay", exact: true }).click();
  await page.getByRole("button", { name: "Thao tác khác" }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Organize pages" })).toBeVisible();
  await expect(page.getByRole("option", { selected: true })).toHaveCount(1);
  await expect(page.getByRole("option")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
});

test("local-only mode is enforced by the browser and survives a reload", async ({ page }) => {
  await openTool(page, "privacy", "Quyền riêng tư");
  await page.locator("label").filter({ hasText: "Chỉ xử lý trên máy này" }).click();
  const isOn = page.getByRole("switch", { name: /Chỉ xử lý trên máy này/ });
  const policy = page.locator('meta[http-equiv="Content-Security-Policy"][content="connect-src \'self\'"]');
  await expect(isOn).toBeChecked();
  await expect(policy).toHaveCount(1);
  await page.reload();
  await expect(isOn).toBeChecked();
  await expect(policy).toHaveCount(1);
  await page.locator("label").filter({ hasText: "Chỉ xử lý trên máy này" }).click();
  await page.getByRole("button", { name: "Tải lại" }).click();
  await expect(isOn).not.toBeChecked();
  await expect(policy).toHaveCount(0);
});

test("a tool opens although the network drops while it loads", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  let isDown = true;
  let dropped = 0;
  await page.route(/\/assets\/.*\.js$/, (route) => {
    // The network is back when the page asks for the files by itself.
    if (route.request().resourceType() === "fetch") isDown = false;
    if (!isDown) return route.fallback();
    dropped += 1;
    return route.abort("failed");
  });
  await page.evaluate(() => (location.hash = "#/sign"));
  await expect(page.getByRole("heading", { level: 1, name: "Ký PDF" })).toBeVisible();
  expect(dropped).toBeGreaterThan(0);
});

test("code that stays away is explained, without loading the page again and again", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  let loads = 0;
  page.on("load", () => (loads += 1));
  await page.route(/\/assets\/Tool-.*\.js$/, (route) =>
    route.request().resourceType() === "fetch" ? route.fallback() : route.abort("failed"),
  );
  await page.evaluate(() => (location.hash = "#/sign"));
  await expect(page.getByRole("heading", { level: 1, name: "Không tải được phần này của trang" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tải lại trang" })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(loads).toBe(1);
});
