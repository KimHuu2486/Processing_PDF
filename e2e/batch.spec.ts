import { makePdf, metadataPdf, textInputs } from "./fixtures";
import { expectZipDownload, openTool, pdfFile, removeFile, upload } from "./support/app";
import { expect, test } from "./support/test";

const button = (page: import("@playwright/test").Page, name: string) => page.getByRole("button", { name, exact: true });

test("đánh số nhiều tệp cùng lúc và giữ tên không trùng", async ({ page }) => {
  await openTool(page, "page-numbers", "Số trang và đầu, chân trang");
  await upload(page, [pdfFile("a.pdf", await makePdf(2)), pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(3))]);
  await expect(page.getByText("Tùy chọn áp dụng cho mọi trang của cả 3 tệp.")).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Từ trang" })).toBeHidden();
  await button(page, "Thêm số trang").click();
  await expect(page.getByRole("heading", { name: "Đã xong 3 tệp" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/^Xong, /)).toHaveCount(3);
  const files = await expectZipDownload(page);
  expect(Object.keys(files).sort()).toEqual(["a_numbered (2).pdf", "a_numbered.pdf", "b_numbered.pdf"]);
  expect(files["b_numbered.pdf"]).toHaveLength(3);
  expect(files["b_numbered.pdf"][2]).toMatch(/3$/);
});

test("một tệp lỗi không dừng các tệp còn lại", async ({ page }) => {
  // A PDF under the name of a text file.
  const notText = await makePdf(1);
  await openTool(page, "text-to-pdf", "Văn bản sang PDF");
  await upload(page, [
    { name: "tot.txt", mimeType: "text/plain", buffer: Buffer.from("Xin chào") },
    { name: "hong.txt", mimeType: "text/plain", buffer: notText },
    { name: "ghi-chu.md", mimeType: "text/markdown", buffer: textInputs().markdown },
  ]);
  await button(page, "Tạo PDF").click();
  await expect(page.getByRole("heading", { name: "Xong 2 tệp, 1 tệp bị lỗi" })).toBeVisible({ timeout: 30_000 });
  await expect(button(page, "Thử lại tệp lỗi")).toBeVisible();
  expect(Object.keys(await expectZipDownload(page)).sort()).toEqual(["ghi-chu.pdf", "tot.pdf"]);

  await removeFile(page, "hong.txt");
  await button(page, "Tạo PDF").click();
  await expect(page.getByRole("heading", { name: "Đã xong 2 tệp" })).toBeVisible({ timeout: 30_000 });
});

test("hủy giữa chừng vẫn giữ các tệp đã xong và làm tiếp được", async ({ page }) => {
  await openTool(page, "pdf-to-images", "PDF sang ảnh");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(60)), pdfFile("c.pdf", await makePdf(1))]);
  await button(page, "Lưu thành ảnh").click();
  await expect(page.getByText(/^Xong, /)).toHaveCount(1, { timeout: 30_000 });
  await page.getByRole("button", { name: "Hủy", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Xong 1 tệp, 2 tệp chưa làm" })).toBeVisible();
  await button(page, "Làm các tệp còn lại").click();
  await expect(page.getByRole("heading", { name: "Đã xong 3 tệp" })).toBeVisible({ timeout: 60_000 });
});

test("xóa thông tin của nhiều tệp", async ({ page }) => {
  const { bytes } = await metadataPdf();
  await openTool(page, "metadata", "Thông tin tài liệu");
  await upload(page, [pdfFile("a.pdf", bytes), pdfFile("b.pdf", bytes)]);
  await button(page, "Xóa tất cả thông tin").click();
  await expect(page.getByRole("heading", { name: "Đã xong 2 tệp" })).toBeVisible({ timeout: 30_000 });
  expect(Object.keys(await expectZipDownload(page))).toHaveLength(2);
});

test("leaving asks until every result was downloaded", async ({ page }) => {
  await openTool(page, "page-colors", "Đổi màu trang");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
  await button(page, "Đổi màu trang").click();
  await expect(page.getByRole("heading", { name: "Đã xong 2 tệp" })).toBeVisible({ timeout: 30_000 });
  const save = async (name: RegExp) => {
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name }).click();
    await download;
  };
  const home = page.getByRole("link", { name: "Về danh sách công cụ" });
  await save(/^a_gray/);
  await home.click();
  await page.getByRole("alertdialog", { name: "Rời công cụ này?" }).getByRole("button", { name: "Ở lại" }).click();
  await save(/^b_gray/);
  await home.click();
  await expect(page.getByRole("heading", { level: 1, name: "Công cụ PDF" })).toBeVisible();
});
