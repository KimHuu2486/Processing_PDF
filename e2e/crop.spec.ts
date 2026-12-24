import { PDFDocument } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openSettings, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("crop áp dụng cùng tỷ lệ cho toàn bộ trang và luôn cảnh báo redaction", async ({
  page,
}) => {
  await openTool(page, "crop", "Cắt lề PDF");
  await expect(page.getByText(/Phần bị cắt chỉ được ẩn đi và vẫn có thể lấy lại/)).toBeVisible();
  await upload(page, pdfFile("crop.pdf", await makePdf(3)));
  await expect(page.getByText("1 / 3")).toBeVisible();
  // The first page is 595 pt high: 21 mm are 10% of it.
  const closeSettings = await openSettings(page);
  await page.getByRole("spinbutton", { name: "Trên (mm)" }).fill("21");
  await page.locator("label").filter({ hasText: "Mọi trang" }).click();
  await expect(page.getByRole("radio", { name: "Mọi trang" })).toBeChecked();
  await closeSettings();
  await page.getByRole("button", { name: "Cắt lề", exact: true }).click();
  await expect(page.getByText(/Phần bị cắt chỉ được ẩn đi và vẫn có thể lấy lại/).last()).toBeVisible();
  const { bytes } = await expectPdfDownload(page);
  const output = await PDFDocument.load(bytes);
  expect(output.getPageCount()).toBe(3);
  output.getPages().forEach((pdfPage, index) => {
    const originalHeight = 595 + index * 10;
    expect(pdfPage.getMediaBox()).toEqual({
      x: 0,
      y: 0,
      width: 420 + index * 10,
      height: originalHeight,
    });
    expect(pdfPage.getCropBox().height).toBeCloseTo(originalHeight * (1 - (21 * 72) / 25.4 / 595), 3);
  });
});

test("the crop frame follows a corner drag", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a mouse");
  await openTool(page, "crop", "Cắt lề PDF");
  await upload(page, pdfFile("crop.pdf", await makePdf(1)));
  const frame = page.getByRole("group", { name: /^Khung giữ lại/ });
  await expect(page.locator("canvas").first()).toBeVisible();
  const before = (await frame.boundingBox())!;
  const corner = (await page.getByRole("button", { name: "Góc trên bên trái" }).boundingBox())!;
  const x = corner.x + corner.width / 2;
  const y = corner.y + corner.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 90, { steps: 6 });
  await page.mouse.up();
  const after = (await frame.boundingBox())!;
  expect(after.x - before.x).toBeCloseTo(60, 0);
  expect(after.y - before.y).toBeCloseTo(90, 0);
  expect(after.x + after.width).toBeCloseTo(before.x + before.width, 0);

  // One drag is one step.
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect.poll(async () => (await frame.boundingBox())!.x).toBeCloseTo(before.x, 0);
  await page.keyboard.press("Control+Shift+z");
  await expect.poll(async () => (await frame.boundingBox())!.x).toBeCloseTo(after.x, 0);
});
