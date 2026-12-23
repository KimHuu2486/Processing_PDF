import { strFromU8, unzipSync } from "fflate";

import { decodeImage } from "../src/test/native";
import { textPdf } from "./fixtures";
import { downloadBytes, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("mỗi trang được chọn thành một slide có ảnh", async ({ page }) => {
  await openTool(page, "pdf-to-powerpoint", "PDF sang PowerPoint");
  await expect(page.getByText(/Chữ trên slide không sửa được/)).toBeVisible();
  await upload(page, pdfFile("bai-giang.pdf", (await textPdf()).bytes));
  await page.getByRole("button", { name: "Thêm tùy chọn" }).click();
  await page.getByRole("textbox", { name: "Trang" }).fill("1, 3");
  await page.getByRole("button", { name: "Chuyển sang PowerPoint" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Đã tạo 2 slide" })).toBeVisible({ timeout: 20_000 });
  // The third page is larger than the first.
  await expect(page.getByText(/Mọi slide dùng chung kích thước của trang đầu tiên\. Trang 3/)).toBeVisible();
  const { download, bytes } = await downloadBytes(page, page.getByRole("link", { name: "Tải xuống", exact: true }));
  expect(download.suggestedFilename()).toBe("bai-giang.pptx");
  const parts = unzipSync(new Uint8Array(bytes));
  const names = Object.keys(parts);
  expect(names.filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))).toHaveLength(2);
  expect(strFromU8(parts["ppt/presentation.xml"])).toContain('sldSz cx="5080000" cy="7620000"');
  const image = names.find((name) => name.startsWith("ppt/media/image1."))!;
  expect((await decodeImage(parts[image])).width).toBe(833);
});
