import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pageSizes, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

const TITLE = "Khổ giấy và lề";

test("pages of different sizes become A4", async ({ page }) => {
  await openTool(page, "page-size", TITLE);
  await upload(page, pdfFile("a.pdf", await makePdf(3)));
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Đổi khổ giấy" }).click();
  const { bytes, pages } = await expectPdfDownload(page);
  expect(await pageSizes(bytes)).toEqual([[595, 842], [595, 842], [595, 842]]);
  expect(pages).toEqual(["Trang thu 1", "Trang thu 2", "Trang thu 3"]);
});

test("content that is cut off by the paper is reported", async ({ page }) => {
  await openTool(page, "page-size", TITLE);
  await upload(page, pdfFile("a.pdf", await makePdf(1)));
  await page.getByRole("button", { name: /Khổ giấy/ }).click();
  await page.getByRole("option", { name: /^A5/ }).click();
  await page.locator("label", { hasText: "Giữ cỡ cũ" }).click();
  await page.getByRole("button", { name: "Đổi khổ giấy" }).click();
  // The fixture is 420 × 595 pt, a hair more than A5 in no direction.
  expect(await pageSizes((await expectPdfDownload(page)).bytes)).toEqual([[420, 595]]);
  await page.getByRole("button", { name: /Khổ giấy/ }).click();
  await page.getByRole("option", { name: "Kích thước khác" }).click();
  await page.getByRole("spinbutton", { name: "Chiều rộng (mm)" }).fill("100");
  await page.getByRole("spinbutton", { name: "Chiều cao (mm)" }).fill("150");
  await page.getByRole("button", { name: "Đổi khổ giấy" }).click();
  await expect(page.getByText(/Trang 1: nội dung lớn hơn khổ giấy mới/)).toBeVisible();
  expect(await pageSizes((await expectPdfDownload(page)).bytes)).toEqual([[283, 425]]);
});

test("margins on chosen pages", async ({ page }) => {
  await openTool(page, "page-size?mode=margins", TITLE);
  await upload(page, pdfFile("a.pdf", await makePdf(2)));
  await page.getByRole("spinbutton", { name: "Trái (mm)" }).fill("25.4");
  await page.getByRole("button", { name: "Thêm tùy chọn" }).click();
  await page.getByRole("textbox", { name: "Trang áp dụng" }).fill("2");
  await expect(page.getByText("Trang này không thay đổi.")).toBeVisible();
  await page.getByRole("button", { name: "Thêm lề" }).click();
  const { bytes, pages } = await expectPdfDownload(page);
  // 25.4 mm left and 10 mm on the other sides.
  expect(await pageSizes(bytes)).toEqual([[420, 595], [530, 662]]);
  expect(pages).toEqual(["Trang thu 1", "Trang thu 2"]);
});
