import type { Page } from "@playwright/test";

import { runNative } from "../src/test/native";
import { makePdf, navigationPdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

/** Titles, pages and levels, as qpdf reads them. */
async function outlines(bytes: Buffer) {
  const { stdout } = await runNative(new Uint8Array(bytes), "qpdf", "--json", "--json-key=outlines", "$file");
  type Node = { title: string; destpageposfrom1: number | null; kids: Node[] };
  const read = ({ title, destpageposfrom1, kids }: Node): unknown => [title, destpageposfrom1, ...kids.map(read)];
  return (JSON.parse(stdout) as { outlines: Node[] }).outlines.map(read);
}

const row = (page: Page, title: string) => page.getByRole("list", { name: "Các dấu trang" }).getByRole("button", { name: new RegExp(`^${title}`) });
const name = (page: Page) => page.getByRole("textbox", { name: "Tên", exact: true });

test("thêm, đổi tên, đổi trang, đổi cấp và hoàn tác", async ({ page }) => {
  await openTool(page, "bookmarks", "Mục lục PDF");
  await upload(page, pdfFile("sach.pdf", (await navigationPdf()).bytes));
  await row(page, "Chương 1").click();
  await name(page).fill("Phần mở đầu");
  await page.getByRole("button", { name: "Thêm dấu trang" }).click();
  await expect(name(page)).toBeFocused();
  await page.keyboard.type("Chương hai");
  await page.getByRole("button", { name: "Trang sau" }).click();
  await page.getByRole("button", { name: "Trang sau" }).click();
  await expect(row(page, "Chương hai")).toContainText("trang 3");
  await page.getByRole("button", { name: "Vào trong một cấp" }).click();
  await page.getByRole("button", { name: "Đưa lên" }).click();

  // Deleting is undone from the line that reports it.
  await row(page, "Mục 1.1").click();
  await page.getByRole("button", { name: "Xóa dấu trang" }).click();
  await expect(row(page, "Mục 1.1")).toHaveCount(0);
  await page.getByText("Đã xóa 1 dấu trang.").locator("..").getByRole("button", { name: "Hoàn tác" }).click();
  await expect(row(page, "Mục 1.1")).toBeVisible();

  await page.getByRole("button", { name: "Lưu mục lục" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Đã lưu mục lục có 3 dấu trang" })).toBeVisible();
  const { bytes } = await expectPdfDownload(page);
  expect(await outlines(bytes)).toEqual([["Phần mở đầu", 1, ["Chương hai", 3], ["Mục 1.1", 2]]]);
});

test("tạo mục lục cho tệp chưa có, và không lưu dấu trang thiếu tên", async ({ page }) => {
  await openTool(page, "bookmarks", "Mục lục PDF");
  await upload(page, pdfFile("trong.pdf", await makePdf(2)));
  await expect(page.getByText(/Chưa có dấu trang nào/)).toBeVisible();
  await page.getByRole("button", { name: "Thêm dấu trang" }).click();
  await page.getByRole("button", { name: "Lưu mục lục" }).click();
  await expect(page.getByRole("alert")).toContainText("Có dấu trang chưa có tên");
  await name(page).fill("Trang bìa");
  await page.getByRole("button", { name: "Lưu mục lục" }).click();
  expect(await outlines((await expectPdfDownload(page)).bytes)).toEqual([["Trang bìa", 1]]);
});
