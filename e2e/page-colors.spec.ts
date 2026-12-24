import type { Page } from "@playwright/test";

import { decodeImage, pixel, popplerRender } from "../src/test/native";
import { colorPdf } from "./fixtures";
import { choose, expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

/** What the user sees at a point of the preview, given as shares of the page. */
async function seen(page: Page, x: number, y: number) {
  const box = (await page.locator("canvas").last().boundingBox())!;
  const png = await page.screenshot({
    clip: { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y), width: 1, height: 1 },
  });
  return pixel(await decodeImage(png), 0, 0);
}

const spread = (color: number[]) => Math.max(...color) - Math.min(...color);

for (const { option, suffix } of [
  { option: "Thang xám", suffix: "_gray" },
  { option: "Đảo màu", suffix: "_inverted" },
]) {
  test(`${option}: bản xem trước giống tệp tải xuống`, async ({ page }) => {
    await openTool(page, "page-colors", "Đổi màu trang");
    await upload(page, pdfFile("mau.pdf", (await colorPdf()).bytes));
    // The red rectangle: from x 40 and y 200 to 300, 90 x 120 points on a 420 x 595 page.
    const at = [80 / 420, 1 - 310 / 595] as const;
    await choose(page, option);
    await page.locator("canvas").last().scrollIntoViewIfNeeded();
    const isInverted = option === "Đảo màu";
    await expect
      .poll(async () => {
        const color = await seen(page, ...at);
        return isInverted ? color[0] < 10 && color[1] > 245 && color[2] > 245 : spread(color) < 5 && color[0] < 200;
      })
      .toBe(true);
    const preview = await seen(page, ...at);

    await page.getByRole("button", { name: "Đổi màu trang" }).click();
    const { download, bytes } = await expectPdfDownload(page);
    expect(download.suggestedFilename()).toBe(`mau${suffix}.pdf`);
    const image = (await popplerRender(new Uint8Array(bytes)))[0];
    const result = pixel(image, Math.round(image.width * at[0]), Math.round(image.height * at[1]));
    result.slice(0, 3).forEach((value, index) => expect(Math.abs(value - preview[index])).toBeLessThan(12));
  });
}
