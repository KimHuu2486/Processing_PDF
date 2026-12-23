import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pageSizes, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

const TITLE = "Bố cục in";

/** The page numbers on each sheet, in the order of the text. */
const numbers = (pages: string[]) => pages.map((text) => [...text.matchAll(/Trang thu (\d+)/g)].map((match) => Number(match[1])));

test("two pages on each A4 sheet", async ({ page }) => {
  await openTool(page, "page-layout", TITLE);
  await upload(page, pdfFile("bai-giang.pdf", await makePdf(5)));
  await expect(page.locator("canvas")).toHaveCount(3);
  await page.getByRole("button", { name: "Xếp trang" }).click();
  await expect(page.getByText("Đã xếp 5 trang lên 3 tờ")).toBeVisible();
  const { bytes, pages } = await expectPdfDownload(page);
  expect(await pageSizes(bytes)).toEqual([[842, 595], [842, 595], [842, 595]]);
  expect(numbers(pages)).toEqual([[1, 2], [3, 4], [5]]);
});

test("a booklet in printing order", async ({ page }) => {
  await openTool(page, "page-layout?mode=booklet", TITLE);
  await upload(page, pdfFile("sach.pdf", await makePdf(8)));
  await expect(page.getByText(/Cần 2 tờ giấy/)).toBeVisible();
  await page.getByRole("button", { name: "Tạo sổ gấp" }).click();
  // The two pages of a side differ in size, so the order of the text may differ too.
  const sides = numbers((await expectPdfDownload(page)).pages).map((side) => side.sort((a, b) => a - b));
  expect(sides).toEqual([[1, 8], [2, 7], [3, 6], [4, 5]]);
});

test("a page cut in half", async ({ page }) => {
  await openTool(page, "page-layout?mode=halves", TITLE);
  await upload(page, pdfFile("quet.pdf", await makePdf(1)));
  await page.locator("label", { hasText: "Trên và dưới" }).click();
  await expect(page.locator("svg text")).toHaveText(["1", "2"]);
  await page.getByRole("button", { name: "Cắt đôi trang", exact: true }).click();
  await expect(page.getByText(/chỉ được ẩn đi và vẫn có thể lấy lại\./)).toBeVisible();
  const { bytes } = await expectPdfDownload(page);
  expect(await pageSizes(bytes)).toEqual([[420, 298], [420, 298]]);
});
