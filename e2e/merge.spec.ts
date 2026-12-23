import { PDFDocument } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("gộp PDF theo đúng thứ tự đã chọn", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [
    pdfFile("trung-ten.pdf", await makePdf(1)),
    pdfFile("trung-ten.pdf", await makePdf(2)),
  ]);
  await expect(page.getByText(/2 file · 3 trang/)).toBeVisible();
  await expect(page.locator("canvas").first()).toBeVisible({
    timeout: 20_000,
  });

  await page.getByRole("button", { name: "Gộp PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  const output = await PDFDocument.load(bytes);
  expect(output.getPages().map((pdfPage) => pdfPage.getSize())).toEqual([
    { width: 420, height: 595 },
    { width: 420, height: 595 },
    { width: 430, height: 605 },
  ]);
  await expect(
    page.getByRole("button", { name: "Chọn tệp" }),
  ).toBeDisabled();
});

test("tên, metadata và bytes tài liệu không rời trình duyệt khi offline", async ({
  context,
  page,
}) => {
  test.skip(
    test.info().project.name !== "chromium",
    "Một phép chứng minh offline trên Chromium là đủ; các engine khác vẫn chạy toàn bộ happy path.",
  );
  await openTool(page, "merge", "Gộp PDF");
  await page.waitForLoadState("networkidle");
  const requestsAfterOffline: string[] = [];
  page.on("request", (request) => {
    requestsAfterOffline.push(
      `${request.method()} ${request.url()} ${request.postData() ?? ""}`,
    );
  });
  await context.setOffline(true);
  await upload(page, [
    pdfFile("noi-bo-a.pdf", await makePdf(1)),
    pdfFile("noi-bo-b.pdf", await makePdf(1)),
  ]);
  await expect(page.getByText(/2 file · 2 trang/)).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("canvas").first()).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Gộp PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  expect(requestsAfterOffline).toEqual([]);
});

test("thêm PDF nhiều lượt vẫn giữ file tốt và xem trước sau khi xóa file", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [
    pdfFile("a.pdf", await makePdf(1)),
    pdfFile("broken.pdf", Buffer.from("not a PDF")),
    pdfFile("b.pdf", await makePdf(2)),
  ]);
  await expect(page.getByText(/2 file · 3 trang/)).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("broken.pdf");
  await page.locator("figure").last().scrollIntoViewIfNeeded();
  await expect(page.locator("canvas")).toHaveCount(2);
  await page.getByRole("button", { name: "Xóa a.pdf", exact: true }).click();
  await upload(page, pdfFile("c.pdf", await makePdf(1)));
  await expect(page.getByText(/2 file · 3 trang/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.locator("figure").last().scrollIntoViewIfNeeded();
  await expect(page.locator("canvas")).toHaveCount(2);
  await page.getByRole("button", { name: "Gộp PDF", exact: true }).click();
  const { bytes } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(3);
});

test("hủy đọc PDF rồi thêm lại và làm lại công cụ", async ({ page }) => {
  await page.addInitScript(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      return this.name === "waiting.pdf" ? new Promise<ArrayBuffer>(() => {}) : read.call(this);
    };
  });
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, pdfFile("waiting.pdf", await makePdf(1)));
  await page.getByRole("button", { name: "Hủy đọc tệp" }).click();
  await expect(page.getByRole("button", { name: "Chọn tệp", exact: true })).toBeEnabled();
  const files = [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))];
  await upload(page, files);
  await expect(page.getByText(/2 file · 2 trang/)).toBeVisible();
  await page.getByRole("button", { name: "Làm lại", exact: true }).click();
  await page.getByRole("button", { name: "Bắt đầu lại", exact: true }).click();
  await upload(page, files);
  await expect(page.getByText(/2 file · 2 trang/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
