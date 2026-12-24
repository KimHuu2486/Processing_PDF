import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

const TITLE = "Số trang và đầu, chân trang";

/** The page's own text and what the tool added, on one line. pdftotext may drop the narrow spaces around a slash. */
const flat = (pages: string[]) => pages.map((text) => text.replace(/\s+/g, " ").replace(/ ?\/ ?/g, "/"));

test("đánh số trang với phạm vi, vị trí và kiểu số tùy chọn", async ({ page }) => {
  await openTool(page, "page-numbers", TITLE);
  await upload(page, pdfFile("danh-so.pdf", await makePdf(3)));
  await expect(page.getByText(/3 trang/)).toBeVisible();
  await page.getByRole("spinbutton", { name: "Từ trang" }).fill("2");
  await page.getByRole("spinbutton", { name: "Số bắt đầu" }).fill("7");
  await page.getByRole("button", { name: /Vị trí/ }).click();
  await page.getByRole("option", { name: "Dưới phải" }).click();
  await page.getByRole("button", { name: /Kiểu số/ }).click();
  await page.getByRole("option", { name: "i, ii, iii", exact: true }).click();
  await page.getByRole("button", { name: "Thêm tùy chọn" }).click();
  await page.getByRole("textbox", { name: "Chữ trước số" }).fill("Trang ");
  await page.getByRole("spinbutton", { name: "Xem trước trang" }).fill("3");
  await expect(page.locator("svg text")).toHaveText("Trang viii");
  await page.getByRole("button", { name: "Thêm số trang" }).click();
  expect(flat((await expectPdfDownload(page)).pages)).toEqual([
    "Trang thu 1",
    "Trang thu 2 Trang vii",
    "Trang thu 3 Trang viii",
  ]);
});

test("a header and a footer with number, count and date", async ({ page }) => {
  await openTool(page, "page-numbers?mode=header-footer", TITLE);
  await upload(page, pdfFile("bao-cao.pdf", await makePdf(2)));
  await page.getByRole("textbox", { name: "Dưới trái" }).fill("Hợp đồng");
  await page.getByRole("button", { name: "Ngày", exact: true }).click();
  await page.getByRole("button", { name: "Thêm tùy chọn" }).click();
  await page.getByLabel("Ngày cần ghi").fill("2026-03-05");
  await expect(page.locator("svg text")).toHaveText(["Hợp đồng 05/03/2026", "1 / 2"]);
  await page.getByRole("button", { name: "Thêm đầu và chân trang" }).click();
  expect(flat((await expectPdfDownload(page)).pages)).toEqual([
    "Trang thu 1 Hợp đồng 05/03/2026 1/2",
    "Trang thu 2 Hợp đồng 05/03/2026 2/2",
  ]);
});
