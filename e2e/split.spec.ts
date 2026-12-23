import type { Page } from "@playwright/test";

import { makePdf } from "./fixtures";
import { expectPdfDownload, expectZipDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

async function open(page: Page, pages: number) {
  await openTool(page, "split", "Tách PDF");
  await upload(page, pdfFile("nguon.pdf", await makePdf(pages)));
  await expect(page.getByText(new RegExp(`${pages} trang`))).toBeVisible();
}
const choose = (page: Page, name: string) => page.locator("label").filter({ hasText: name }).click();
const split = (page: Page) => page.getByRole("button", { name: "Tách PDF" }).click();

test("tách theo khoảng trang, mỗi khoảng một tệp", async ({ page }) => {
  await open(page, 4);
  await page.getByRole("textbox", { name: "Khoảng trang" }).fill("2-3, 4, 1-");
  await split(page);
  expect(await expectZipDownload(page)).toEqual({
    "nguon_2-3.pdf": ["Trang thu 2", "Trang thu 3"],
    "nguon_4.pdf": ["Trang thu 4"],
    "nguon_1-4.pdf": ["Trang thu 1", "Trang thu 2", "Trang thu 3", "Trang thu 4"],
  });
});

test("tách từng trang, đều nhau, trang chẵn và lẻ", async ({ page }) => {
  await open(page, 3);
  await choose(page, "Từng trang");
  await split(page);
  expect(Object.values(await expectZipDownload(page))).toEqual([["Trang thu 1"], ["Trang thu 2"], ["Trang thu 3"]]);

  await choose(page, "Đều nhau");
  await page.getByRole("spinbutton", { name: "Số trang mỗi tệp" }).fill("2");
  await split(page);
  expect(Object.values(await expectZipDownload(page))).toEqual([["Trang thu 1", "Trang thu 2"], ["Trang thu 3"]]);

  await choose(page, "Chẵn và lẻ");
  await split(page);
  expect(await expectZipDownload(page)).toEqual({
    "nguon_odd.pdf": ["Trang thu 1", "Trang thu 3"],
    "nguon_even.pdf": ["Trang thu 2"],
  });

  await choose(page, "Trang chẵn");
  await split(page);
  expect((await expectPdfDownload(page)).pages).toEqual(["Trang thu 2"]);
});

test("từ chối PDF hỏng và giữ người dùng tại công cụ", async ({ page }) => {
  await openTool(page, "split", "Tách PDF");
  await upload(
    page,
    pdfFile("hong.pdf", Buffer.from("%PDF-1.7\nnot-a-valid-document")),
  );
  await expect(page.getByRole("alert")).toContainText(
    "Tệp PDF bị hỏng nên không mở được",
  );
  await expect(
    page.getByRole("heading", { level: 1, name: "Tách PDF" }),
  ).toBeVisible();
});
