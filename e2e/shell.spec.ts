import { globSync, readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { makePdf } from "./fixtures";
import { fitsViewport, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations;

async function choose(page: Page, item: string) {
  await page.getByRole("button", { name: "Menu" }).click();
  const entry = page.getByRole("menuitemradio", { name: item });
  await entry.click();
  // The menu fades out, and axe would measure its half-transparent text.
  await expect(entry).toHaveCount(0);
}

test("the home page lists every tool that works, and nothing else", async ({ page }) => {
  await openTool(page, "", "Công cụ PDF");
  const links = page.getByRole("main").getByRole("listitem").getByRole("link");
  // A build without a server leaves out the tools that need one.
  const offered = globSync("src/features/*/tool.ts").filter(
    (path) => process.env.VITE_API_ORIGIN || !readFileSync(path, "utf8").includes('execution: "server"'),
  );
  await expect(links).toHaveCount(offered.length);
  await expect(page.getByText("By KimHuu", { exact: true })).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
  expect(await violations(page)).toEqual([]);
});

test("search finds a tool without diacritics and opens it from the keyboard", async ({ page }) => {
  await openTool(page, "", "Công cụ PDF");
  await page.getByRole("combobox", { name: "Tìm công cụ" }).fill("tach");
  await expect(page.getByRole("option").first()).toContainText("Tách PDF");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Tách PDF" })).toBeVisible();
});

test("language and theme are kept, and the theme is set before the first paint", async ({ page }) => {
  await openTool(page, "", "Công cụ PDF");
  await choose(page, "English");
  await expect(page.getByRole("heading", { level: 1, name: "PDF tools" })).toBeVisible();
  await choose(page, "Dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await violations(page)).toEqual([]);

  // The app's own script is held back, so only the head script can have set the theme.
  await page.route("**/assets/index-*.js", async (route) => {
    await new Promise((done) => setTimeout(done, 1_000));
    await route.continue();
  });
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark", { timeout: 900 });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1, name: "PDF tools" })).toBeVisible();
});

test("a pinned tool and a used tool come first after a reload", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => localStorage.setItem("pdf-tools.pinned", '["crop"]'));
  await openTool(page, "merge", "Gộp PDF");
  await page.goto("./#/");
  await page.reload();
  await expect(page.getByRole("region", { name: "Đã ghim" }).getByRole("link")).toHaveText([/Cắt lề PDF/]);
  await expect(page.getByRole("region", { name: "Dùng gần đây" }).getByRole("link")).toHaveText([/Gộp PDF/]);
});

test("an unknown address offers the way back", async ({ page }) => {
  await openTool(page, "khong-co", "Không tìm thấy trang này");
  expect(await violations(page)).toEqual([]);
  await page.getByRole("link", { name: "Xem tất cả công cụ" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Công cụ PDF" })).toBeVisible();
});

test("opening a file offers the tools that take it", async ({ page }) => {
  await openTool(page, "", "Công cụ PDF");
  await upload(page, pdfFile("hop-dong.pdf", await makePdf(3)));
  const dialog = page.getByRole("dialog", { name: "Chọn việc cần làm với tệp này" });
  await expect(dialog.getByRole("button", { name: "Tách PDF" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Ảnh sang PDF" })).toHaveCount(0);
  expect(await violations(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Tách PDF" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tách PDF" })).toBeVisible();
});

test("the footer links to the licences of the libraries", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("contentinfo").getByRole("link", { name: "Giấy phép" }).click();
  await expect(page).toHaveURL(/\/licenses\/third-party\.txt$/);
  await expect(page.locator("body")).toContainText("react-dom");
});
