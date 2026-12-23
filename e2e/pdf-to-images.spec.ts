import { unzipSync } from "fflate";

import { decodeImage, pixel } from "../src/test/native";
import { colorPdf, imagePdf, textPdf } from "./fixtures";
import { choose, downloadBytes, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("lưu từng trang thành JPG trong một tệp ZIP", async ({ page }) => {
  await openTool(page, "pdf-to-images", "PDF sang ảnh");
  await upload(page, pdfFile("tai-lieu.pdf", (await textPdf()).bytes));
  await page.getByRole("button", { name: "Lưu thành ảnh" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Đã lưu 3 ảnh" })).toBeVisible({ timeout: 20_000 });
  const { bytes } = await downloadBytes(page, page.getByRole("button", { name: "Tải tất cả (ZIP)" }));
  const images = Object.entries(unzipSync(new Uint8Array(bytes)));
  expect(images.map(([name]) => name)).toEqual(["tai-lieu_page-1.jpg", "tai-lieu_page-2.jpg", "tai-lieu_page-3.jpg"]);
  // 400 x 600 points at 150 dpi.
  const first = await decodeImage(images[0][1]);
  expect([first.width, first.height]).toEqual([833, 1250]);
});

test("lưu một trang thành PNG đúng màu và đúng độ phân giải", async ({ page }) => {
  await openTool(page, "pdf-to-images", "PDF sang ảnh");
  await upload(page, pdfFile("mau.pdf", (await colorPdf()).bytes));
  await choose(page, "PNG");
  await page.getByRole("button", { name: /Thông thường \(150 dpi\)/ }).click();
  await page.getByRole("option", { name: /300 dpi/ }).click();
  await page.getByRole("button", { name: "Lưu thành ảnh" }).click();
  const { download, bytes } = await downloadBytes(page, page.getByRole("link", { name: "Tải xuống", exact: true }));
  expect(download.suggestedFilename()).toBe("mau_page-1.png");
  const image = await decodeImage(bytes);
  expect([image.width, image.height]).toEqual([1750, 2479]);
  expect(pixel(image, (80 / 420) * image.width, (1 - 310 / 595) * image.height).slice(0, 3)).toEqual([255, 0, 0]);
});

test("lấy các ảnh có trong tệp, và nói rõ khi không có ảnh nào", async ({ page }) => {
  await openTool(page, "pdf-to-images", "PDF sang ảnh");
  await upload(page, pdfFile("anh.pdf", (await imagePdf()).bytes));
  await choose(page, "Ảnh có trong tệp");
  await page.getByRole("button", { name: "Lấy ảnh" }).click();
  await expect(page.getByRole("heading", { level: 2, name: /^Đã lấy \d+ ảnh/ })).toBeVisible({ timeout: 20_000 });
  const { bytes } = await downloadBytes(page, page.getByRole("button", { name: "Tải tất cả (ZIP)" }));
  const images = Object.values(unzipSync(new Uint8Array(bytes)));
  expect(images.length).toBeGreaterThanOrEqual(4);
  for (const image of images) expect((await decodeImage(image)).width).toBe(16);

  await page.getByRole("button", { name: "Làm tệp khác" }).click();
  await upload(page, pdfFile("chu.pdf", (await textPdf()).bytes));
  await page.getByRole("button", { name: "Lấy ảnh" }).click();
  await expect(page.getByRole("alert")).toContainText("Tệp này không có ảnh nào để lấy");
});
