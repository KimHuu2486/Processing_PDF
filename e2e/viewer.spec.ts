import AxeBuilder from "@axe-core/playwright";
import { degrees, PDFDocument } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";

import { imagePdf, longDocumentPdf, type LongDocument } from "./fixtures";
import { fitsViewport, openTool, pageSizes, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { center } from "./support/touch";

const paper = (page: Page, number: number) => page.getByRole("group", { name: `Trang ${number}`, exact: true });
const area = (page: Page) => page.getByRole("region", { name: /^Tài liệu, trang/ });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const pageNumber = (page: Page) => page.getByRole("button", { name: /Đến trang khác$/ });

async function openDocument(page: Page, options: LongDocument = {}) {
  await openTool(page, "viewer", "Xem PDF");
  await upload(page, pdfFile("hop-dong.pdf", await longDocumentPdf(options)));
  await expect(paper(page, 1).locator("canvas").first()).toBeVisible({ timeout: 20_000 });
}

async function goToPage(page: Page, number: string) {
  await pageNumber(page).click();
  const dialog = page.getByRole("dialog", { name: "Đến trang" });
  await dialog.getByRole("textbox").fill(number);
  await page.keyboard.press("Enter");
  return dialog;
}

async function find(page: Page, text: string) {
  await page.keyboard.press("Control+f");
  await page.getByRole("textbox", { name: "Tìm trong tài liệu" }).fill(text);
  return page.getByRole("search").getByRole("status");
}

/** Opens the side panel where narrow screens hide it in a sheet. */
async function openPanel(page: Page) {
  // A sheet that is closing still has its controls.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  if (!(await page.getByRole("radio", { name: "Dấu trang" }).count())) await button(page, "Trang và dấu trang").click();
}

/** Copies the selection and returns what reaches the clipboard. */
async function copied(page: Page) {
  // Listening first: a key can overtake a script that is still on its way.
  await page.evaluate(() => {
    delete document.body.dataset.copied;
    window.addEventListener(
      "copy",
      (event) => {
        document.body.dataset.copied = event.clipboardData!.getData("text/plain");
      },
      { once: true },
    );
  });
  // Headless WebKit ignores the keys on every page, but not the command behind them.
  const isWebKit = page.context().browser()!.browserType().name() === "webkit";
  if (isWebKit) await page.evaluate(() => document.execCommand("copy"));
  else await page.keyboard.press("Control+c");
  await expect(page.locator("body[data-copied]")).toHaveCount(1);
  return page.evaluate(() => document.body.dataset.copied!);
}

async function violations(page: Page) {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
  const found = (await new AxeBuilder({ page }).withTags(tags).analyze()).violations;
  // The document decides how large its links are and where they lie.
  return found.filter(({ id, nodes }) => id !== "target-size" || nodes.some(({ html }) => !html.includes('role="link"')));
}

test("a long file keeps only the pages near the window", async ({ page }) => {
  await openDocument(page, { pages: 100, megabytes: 20 });
  const pages = page.locator("[data-page]");
  expect(await pages.count()).toBeLessThanOrEqual(5);
  await goToPage(page, "60");
  await expect(paper(page, 60).locator("canvas").first()).toBeVisible();
  await expect(pageNumber(page)).toHaveText("60 / 100");
  await expect(paper(page, 1)).toHaveCount(0);
  await area(page).focus();
  await page.keyboard.press("End");
  await expect(pageNumber(page)).toHaveText("100 / 100");
  await expect(paper(page, 100).locator("canvas").first()).toBeVisible();
  expect(await pages.count()).toBeLessThanOrEqual(5);
});

test("a page number outside the file is explained", async ({ page }) => {
  await openDocument(page);
  const dialog = await goToPage(page, "9");
  await expect(dialog.getByText("Nhập số trang từ 1 đến 5.")).toBeVisible();
  await dialog.getByRole("textbox").fill("4");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(pageNumber(page)).toHaveText("4 / 5");
});

test("zooming keeps the place, draws sharply and limits the canvas", async ({ page }) => {
  await openDocument(page, { pages: 12, sizes: { 3: [841.89, 595.28] } });
  await goToPage(page, "6");
  const width = async () => (await paper(page, 6).boundingBox())!.width;
  const before = await width();
  await button(page, "Phóng to").click();
  await expect.poll(width).toBeGreaterThan(before);
  await page.keyboard.press("Control+0");
  const fitted = (await area(page).evaluate((element) => element.clientWidth)) - 32;
  await expect.poll(async () => Math.abs((await width()) - fitted)).toBeLessThanOrEqual(1);
  for (let step = 0; step < 14; step++) await page.keyboard.press("Control+=");
  await expect(pageNumber(page)).toHaveText("6 / 12");
  await expect.poll(width).toBeGreaterThan(3900);
  await expect
    .poll(() =>
      paper(page, 6).evaluate((element) => {
        const sizes = [...element.querySelectorAll("canvas")].map((canvas) => ({
          pixels: canvas.width * canvas.height,
          ratio: canvas.width / canvas.getBoundingClientRect().width,
        }));
        return {
          isSharp: Math.max(...sizes.map(({ ratio }) => ratio)) >= Math.min(1, window.devicePixelRatio) * 0.95,
          isBounded: sizes.every(({ pixels }) => pixels <= 8_100_000),
        };
      }),
    )
    .toEqual({ isSharp: true, isBounded: true });
  expect(await fitsViewport(page)).toBe(true);
});

test("Ctrl and the wheel zoom at the pointer", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a mouse");
  await openDocument(page);
  // A page wider than the window has room to move in both directions.
  await page.keyboard.press("Control+0");
  await page.keyboard.press("Control+=");
  await page.waitForTimeout(300);
  const heading = async () => (await paper(page, 1).getByText("Hợp đồng số 1").boundingBox())!;
  const before = await heading();
  await page.mouse.move(before.x + 1, before.y + before.height / 2);
  await page.keyboard.down("Control");
  for (let step = 0; step < 4; step++) await page.mouse.wheel(0, -60);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await heading()).width).toBeGreaterThan(before.width * 1.5);
  const after = await heading();
  expect(Math.abs(after.x - before.x)).toBeLessThan(6);
  expect(Math.abs(after.y + after.height / 2 - (before.y + before.height / 2))).toBeLessThan(6);
});

test("two fingers zoom the document and not the page around it", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "needs touch gestures from Chromium");
  await openDocument(page);
  const before = (await paper(page, 1).boundingBox())!;
  const middle = center((await area(page).boundingBox())!);
  const session = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove", half: number) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: [{ x: middle.x - half, y: middle.y, id: 0 }, { x: middle.x + half, y: middle.y, id: 1 }],
    });
  await touch("touchStart", 40);
  for (let half = 45; half <= 100; half += 5) await touch("touchMove", half);
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => (await paper(page, 1).boundingBox())!.width / before.width).toBeGreaterThan(1.8);
  expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(1);
});

test("the view can be turned, and the text turns with it", async ({ page, isMobile }) => {
  await openDocument(page);
  if (isMobile) {
    await button(page, "Thao tác khác").click();
    await page.getByRole("menuitem", { name: "Xoay cách xem" }).click();
  } else {
    await button(page, "Xoay cách xem").click();
  }
  await expect
    .poll(async () => {
      const box = (await paper(page, 1).boundingBox())!;
      return box.width > box.height;
    })
    .toBe(true);
  const heading = paper(page, 1).getByText("Hợp đồng số 1");
  await expect.poll(async () => {
    const box = await heading.boundingBox();
    return box ? box.height > box.width : false;
  }).toBe(true);
});

test("Vietnamese text can be selected and copied", async ({ page }) => {
  await openDocument(page);
  await expect(paper(page, 1).getByText("Hợp đồng số 1")).toBeAttached();
  await area(page).focus();
  await page.keyboard.press("Control+a");
  const text = await copied(page);
  expect(text).toContain("Hợp đồng số 1");
  expect(text).toContain("Bên A đồng ý thanh toán cho bên B theo tiến độ đã thỏa thuận.");
  expect(text).not.toContain("Hợp đồng số 2");
  expect(text).toBe(text.normalize("NFC"));
});

test("a selection across many pages copies the pages in between", async ({ page }) => {
  await openDocument(page, { pages: 12 });
  await expect(paper(page, 1).getByText("Hợp đồng số 1")).toBeAttached();
  await paper(page, 1).evaluate((element) => {
    const [first] = element.querySelectorAll(".viewer-text span");
    window.getSelection()!.setBaseAndExtent(first.firstChild!, 0, first.firstChild!, 3);
  });
  // By scrolling, because typing into a field gives up the selection.
  await area(page).evaluate((element) => {
    element.scrollTop = (element.scrollHeight * 6.2) / 12;
  });
  await expect(paper(page, 7).getByText("Hợp đồng số 7")).toBeAttached();
  await paper(page, 7).evaluate((element) => {
    const [first] = element.querySelectorAll(".viewer-text span");
    const selection = window.getSelection()!;
    selection.setBaseAndExtent(selection.anchorNode!, 0, first.firstChild!, 8);
  });
  for (const number of [2, 3, 4, 5, 6]) await expect(paper(page, number).getByText(`Hợp đồng số ${number}`)).toBeAttached();
  await area(page).focus();
  const text = await copied(page);
  for (const number of [1, 2, 3, 4, 5, 6]) expect(text).toContain(`Hợp đồng số ${number}`);
});

test("text is found with and without diacritics, and every match is marked", async ({ page }) => {
  await openDocument(page, { pages: 30 });
  const status = await find(page, "hop dong");
  await expect(status).toHaveText("1 / 30");
  await expect(paper(page, 1).locator(".viewer-match.is-active")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("2 / 30");
  await expect(paper(page, 2).locator(".viewer-match.is-active")).toBeInViewport();
  await page.keyboard.press("Shift+Enter");
  await button(page, "Kết quả trước").click();
  await expect(status).toHaveText("30 / 30");
  await expect(paper(page, 30).locator(".viewer-match.is-active")).toBeInViewport();

  await page.locator("label").filter({ hasText: "Đúng dấu" }).click();
  await expect(status).toHaveText("Không tìm thấy");
  await page.getByRole("textbox", { name: "Tìm trong tài liệu" }).fill("hợp đồng");
  await expect(status).toHaveText(/^\d+ \/ 30$/);
  await page.locator("label").filter({ hasText: "Đúng hoa thường" }).click();
  await expect(status).toHaveText("Không tìm thấy");

  await page.getByRole("textbox", { name: "Tìm trong tài liệu" }).press("Escape");
  await expect(page.getByRole("search")).toHaveCount(0);
  await expect(page.locator(".viewer-match")).toHaveCount(0);
});

test("a match lies on its word", async ({ page }) => {
  await openDocument(page);
  await find(page, "cộng hòa");
  const mark = (await paper(page, 1).locator(".viewer-match.is-active").boundingBox())!;
  const line = (await paper(page, 1).getByText("Cộng hòa xã hội").boundingBox())!;
  expect(Math.abs(mark.x - line.x)).toBeLessThan(2);
  // Browsers measure the height of a line in their own way.
  expect(Math.abs(mark.y + mark.height / 2 - (line.y + line.height / 2))).toBeLessThan(line.height / 4);
  expect(mark.width / line.width).toBeGreaterThan(0.15);
  expect(mark.width / line.width).toBeLessThan(0.35);
});

test("a file without text says so", async ({ page }) => {
  await openTool(page, "viewer", "Xem PDF");
  await upload(page, pdfFile("quet.pdf", (await imagePdf()).bytes));
  await expect(paper(page, 1).locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  await expect(await find(page, "a")).toHaveText("Tệp này không có chữ để tìm. Có thể đây là bản quét.");
});

test("bookmarks and thumbnails lead to their pages", async ({ page }) => {
  await openDocument(page, { pages: 20 });
  await openPanel(page);
  await page.locator("label").filter({ hasText: "Dấu trang" }).click();
  await expect(button(page, "Mục 1.1: Định nghĩa")).toHaveCount(0);
  await button(page, "Mở Chương 1: Điều khoản chung").click();
  await button(page, "Mục 1.1: Định nghĩa").click();
  await expect(pageNumber(page)).toHaveText("2 / 20");
  await openPanel(page);
  await page.locator("label").filter({ hasText: /^Trang$/ }).click();
  await button(page, "Xem trước trang 5").click();
  await expect(pageNumber(page)).toHaveText("5 / 20");
});

test("links stay in the document or show their address first, and nothing runs", async ({ page, context }) => {
  await context.route("https://example.invalid/**", (route) => route.abort());
  await openDocument(page);
  await expect(paper(page, 1).getByRole("link")).toHaveCount(2);
  await paper(page, 1).getByRole("link", { name: "Liên kết trong tài liệu" }).click();
  await expect(pageNumber(page)).toHaveText("3 / 5");
  await goToPage(page, "1");
  await paper(page, 1).getByRole("link", { name: /^Liên kết tới https:/ }).click();
  const dialog = page.getByRole("dialog", { name: "Mở liên kết trong tài liệu?" });
  await expect(dialog.getByText("https://example.invalid/hop-dong?so=1")).toBeVisible();
  const link = dialog.getByRole("link", { name: "Mở liên kết" });
  await expect(link).toHaveAttribute("href", "https://example.invalid/hop-dong?so=1");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(link).toHaveAttribute("target", "_blank");
  await dialog.getByRole("button", { name: "Hủy" }).click();
  expect(context.pages()).toHaveLength(1);
  expect(await page.evaluate(() => "__pwned" in window)).toBe(false);
});

test("a file with a password asks for it and keeps nothing", async ({ page }) => {
  const locked = await PDFDocument.load(await longDocumentPdf({ pages: 2 }));
  locked.encrypt({ userPassword: "mật khẩu", ownerPassword: "chủ" });
  await openTool(page, "viewer", "Xem PDF");
  await upload(page, pdfFile("khoa.pdf", Buffer.from(await locked.save())));
  const dialog = page.getByRole("dialog", { name: "Tệp có mật khẩu" });
  const field = dialog.getByLabel("Mật khẩu", { exact: true });
  await field.fill("sai");
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("Mật khẩu không đúng. Kiểm tra lại chữ hoa và chữ thường.")).toBeVisible();
  await field.fill("mật khẩu");
  await page.keyboard.press("Enter");
  await expect(paper(page, 1).locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.body.innerHTML]));
  expect(stored).not.toContain("mật khẩu");
});

test("no password means no file, and a clear reason", async ({ page }) => {
  const document = await PDFDocument.load(await longDocumentPdf({ pages: 1 }));
  document.encrypt({ userPassword: "x", ownerPassword: "y" });
  await openTool(page, "viewer", "Xem PDF");
  await upload(page, pdfFile("khoa.pdf", Buffer.from(await document.save())));
  await expect(page.getByRole("dialog", { name: "Tệp có mật khẩu" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alert")).toHaveText("khoa.pdf: Tệp có mật khẩu. Nhập mật khẩu để mở.");
  await expect(button(page, "Chọn tệp")).toBeVisible();
});

test("the print has the real pages in their size and orientation", async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "only desktop Chromium can save a print");
  const source = await PDFDocument.load(await longDocumentPdf({ pages: 4, sizes: { 1: [841.89, 595.28], 3: [300, 200] } }));
  source.getPage(2).setRotation(degrees(90));
  await openTool(page, "viewer", "Xem PDF");
  await page.evaluate(() => {
    window.print = () => document.body.setAttribute("data-printed", "");
  });
  await upload(page, pdfFile("in.pdf", Buffer.from(await source.save())));
  await expect(paper(page, 1).locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  // The turned view must not turn the print.
  await button(page, "Xoay cách xem").click();
  await button(page, "In").click();
  await expect(page.locator("body[data-printed]")).toHaveCount(1, { timeout: 20_000 });
  const printed = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const near = (await pageSizes(printed)).map(([width, height]) => [Math.round(width / 5), Math.round(height / 5)]);
  expect(near).toEqual([[119, 168], [168, 119], [168, 119], [60, 40]]);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.locator(".viewer-print")).toHaveCount(0);
  await expect(area(page)).toBeVisible();
});

test("the open file goes on to another tool", async ({ page }) => {
  await openDocument(page, { pages: 3 });
  await button(page, "Thao tác khác").click();
  await page.getByRole("menuitem", { name: "Làm tiếp với tệp này" }).click();
  const dialog = page.getByRole("dialog", { name: "Chọn việc cần làm với tệp này" });
  await expect(dialog.getByRole("button", { name: "Xem PDF" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Tách PDF" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tách PDF" })).toBeVisible();
  await expect(page.getByText("hop-dong.pdf").first()).toBeVisible();
});

test("search, bookmarks and controls are accessible and large enough", async ({ page }) => {
  await openDocument(page);
  await find(page, "hop dong");
  await expect(page.locator(".viewer-match").first()).toBeVisible();
  expect(await violations(page)).toEqual([]);
  const small = await page.locator("button:visible:not([role=link])").evaluateAll((buttons) =>
    buttons
      .filter((element) => !element.closest("[data-page]") && !element.classList.contains("sr-only"))
      .map((element) => ({ name: element.getAttribute("aria-label") ?? element.textContent, ...element.getBoundingClientRect().toJSON() }))
      .filter(({ width, height }) => width < 44 || height < 44)
      .map(({ name }) => name),
  );
  expect(small).toEqual([]);
  for (const width of [320, 360, 430]) {
    await page.setViewportSize({ width, height: 640 });
    expect(await fitsViewport(page), `horizontal scroll at ${width}px`).toBe(true);
    await expect(button(page, "Đóng phần tìm chữ")).toBeInViewport({ ratio: 1 });
  }
  await openPanel(page);
  await page.locator("label").filter({ hasText: "Dấu trang" }).click();
  await expect(button(page, "Phụ lục")).toBeVisible();
  await page.waitForTimeout(300); // The sheet fades in, and axe would measure half-transparent text.
  expect(await violations(page)).toEqual([]);
});
