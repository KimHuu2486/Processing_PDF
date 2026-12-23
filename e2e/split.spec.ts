import { PDFDocument } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("tách khoảng trang theo chỉ số 1-based và inclusive", async ({ page }) => {
  await openTool(page, "split", "Tách PDF");
  await upload(page, pdfFile("nguon.pdf", await makePdf(4)));
  await expect(page.getByText(/4 trang/)).toBeVisible();
  await expect(page.locator("canvas").first()).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("spinbutton", { name: "Trang bắt đầu" }).fill("2");
  await page.getByRole("spinbutton", { name: "Trang kết thúc" }).fill("3");
  await page.getByRole("button", { name: "Tách khoảng trang" }).click();
  const { bytes } = await expectPdfDownload(page);
  const output = await PDFDocument.load(bytes);
  expect(output.getPages().map((pdfPage) => pdfPage.getSize())).toEqual([
    { width: 430, height: 605 },
    { width: 440, height: 615 },
  ]);
});

test("từ chối PDF hỏng và giữ người dùng tại công cụ", async ({ page }) => {
  await openTool(page, "split", "Tách PDF");
  await upload(
    page,
    pdfFile("hong.pdf", Buffer.from("%PDF-1.7\nnot-a-valid-document")),
  );
  await expect(page.getByRole("alert")).toContainText(
    "PDF bị hỏng hoặc có cấu trúc không hợp lệ",
  );
  await expect(
    page.getByRole("heading", { level: 1, name: "Tách PDF" }),
  ).toBeVisible();
});
