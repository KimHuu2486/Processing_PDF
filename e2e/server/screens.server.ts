// The server tools in every width, theme and language. The conversions themselves are in tools.server.ts.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { damagedPdfs, docx, makePdf, pptx, xlsx } from "../fixtures";
import { fitsViewport, openTool, upload } from "../support/app";
import { setLook, type Look } from "../support/states";
import { expect, test } from "./support";

const WIDTHS = [320, 360, 390, 768, 1024, 1440, 1920];
const LOOKS: Look[] = [
  { theme: "light", locale: "vi" },
  { theme: "dark", locale: "en" },
];
const NAME = "a".repeat(120);

const pdf = () => makePdf(2);
const TOOLS = [
  { route: "compress", vi: ["Giảm dung lượng", "Giảm dung lượng"], en: ["Compress PDF", "Compress PDF"], file: pdf, type: ".pdf" },
  { route: "repair", vi: ["Sửa tệp lỗi", "Sửa tệp"], en: ["Repair PDF", "Repair PDF"], file: async () => (await damagedPdfs()).truncated, type: ".pdf" },
  { route: "deskew", vi: ["Chỉnh thẳng trang", "Chỉnh thẳng trang"], en: ["Deskew pages", "Straighten pages"], file: pdf, type: ".pdf" },
  { route: "word-to-pdf", vi: ["Word sang PDF", "Chuyển sang PDF"], en: ["Word to PDF", "Convert to PDF"], file: async () => docx(["a"]), type: ".docx" },
  { route: "excel-to-pdf", vi: ["Excel sang PDF", "Chuyển sang PDF"], en: ["Excel to PDF", "Convert to PDF"], file: async () => xlsx([["a"]]), type: ".xlsx" },
  { route: "powerpoint-to-pdf", vi: ["PowerPoint sang PDF", "Chuyển sang PDF"], en: ["PowerPoint to PDF", "Convert to PDF"], file: async () => pptx(["a"]), type: ".pptx" },
  { route: "pdf-to-word", vi: ["PDF sang Word", "Chuyển sang Word"], en: ["PDF to Word", "Convert to Word"], file: pdf, type: ".pdf" },
  { route: "pdf-to-excel", vi: ["PDF sang Excel", "Lấy bảng ra Excel"], en: ["PDF to Excel", "Get tables as Excel"], file: pdf, type: ".pdf" },
  { route: "pdf-to-html", vi: ["PDF sang HTML", "Chuyển sang HTML"], en: ["PDF to HTML", "Convert to HTML"], file: pdf, type: ".pdf" },
  { route: "pdf-to-pdfa", vi: ["PDF sang PDF/A", "Chuyển sang PDF/A"], en: ["PDF to PDF/A", "Convert to PDF/A"], file: pdf, type: ".pdf" },
  { route: "sanitize", vi: ["Làm sạch tệp", "Làm sạch tệp"], en: ["Sanitize PDF", "Sanitize PDF"], file: pdf, type: ".pdf" },
] as const;

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
async function expectAccessible(page: Page) {
  // An element that is still fading in has too little contrast.
  await page.evaluate(() => {
    const ending = document.getAnimations().filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity);
    return Promise.all(ending.map(({ finished }) => finished.catch(() => {})));
  });
  // Controls that are scrolled halfway under the bar at the top would count as too small.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  expect((await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations).toEqual([]);
}

async function expectToFit(page: Page, action?: string) {
  const { height, width: original } = page.viewportSize()!;
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await fitsViewport(page), `horizontal scroll at ${width}px`).toBe(true);
    if (!action) continue;
    const box = (await page.getByRole("button", { name: action, exact: true }).boundingBox())!;
    expect(box.x, `"${action}" is cut off at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `"${action}" is cut off at ${width}px`).toBeLessThanOrEqual(width);
    expect(box.height, `"${action}" is too low at ${width}px`).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: original, height });
}

for (const look of LOOKS) {
  for (const { route, type, file, ...texts } of TOOLS) {
    const [title, action] = texts[look.locale];
    test(`${route} is readable and fits (${look.theme}, ${look.locale})`, async ({ page }) => {
      await setLook(page, look);
      await openTool(page, route, title);
      await expectAccessible(page);
      await expectToFit(page);
      await upload(page, { name: `${NAME}${type}`, mimeType: "", buffer: await file() });
      await expect(page.getByRole("button", { name: action, exact: true })).toBeVisible();
      await expectAccessible(page);
      await expectToFit(page, action);
    });
  }

  test(`consent, waiting and result are readable and fit (${look.theme}, ${look.locale})`, async ({ page, server }) => {
    const isVi = look.locale === "vi";
    await setLook(page, look);
    await openTool(page, "repair", isVi ? "Sửa tệp lỗi" : "Repair PDF");
    await server.set("asleep");
    await upload(page, { name: `${NAME}.pdf`, mimeType: "", buffer: (await damagedPdfs()).truncated });
    await page.getByRole("button", { name: isVi ? "Sửa tệp" : "Repair PDF", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expectAccessible(page);
    await expectToFit(page, isVi ? "Tải lên và xử lý" : "Upload and process");
    await page.getByRole("button", { name: isVi ? "Tải lên và xử lý" : "Upload and process" }).click();
    await expect(page.getByText(isVi ? "Đang khởi động máy chủ" : "Starting the server")).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expectAccessible(page);
    await expectToFit(page, isVi ? "Hủy" : "Cancel");
    await server.set("up");
    await expect(page.getByRole("link", { name: isVi ? "Tải xuống" : "Download", exact: true })).toBeVisible({ timeout: 60_000 });
    await expectAccessible(page);
    await expectToFit(page);
  });
}

test("a server tool works with the keyboard alone", async ({ page, isMobile }) => {
  test.skip(isMobile, "no keyboard");
  await openTool(page, "repair", "Sửa tệp lỗi");
  await upload(page, { name: "a.pdf", mimeType: "", buffer: await makePdf(1) });
  const run = page.getByRole("button", { name: "Sửa tệp", exact: true });
  await expect(run).toBeVisible();
  for (let step = 0; step < 30 && !(await run.evaluate((element) => element === document.activeElement)); step += 1) {
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Enter");
  const agree = page.getByRole("button", { name: "Tải lên và xử lý" });
  await expect(agree).toBeVisible();
  for (let step = 0; step < 6 && !(await agree.evaluate((element) => element === document.activeElement)); step += 1) {
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Enter");
  // Focus goes to the heading of the result, so the next stop is the download or a detail before it.
  await expect(page.getByRole("heading", { name: "Không tìm thấy lỗi trong tệp" })).toBeFocused({ timeout: 60_000 });
});
