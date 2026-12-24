import { PDFDocument } from "@cantoo/pdf-lib";

import { makePdf } from "./fixtures";
import { expectPdfDownload, pdfFile, upload } from "./support/app";
import { MOUNTS } from "./support/mounts";
import { expect, test } from "./support/test";

for (const mount of MOUNTS) {
  test(`one build completes a merge when served under ${mount}`, async ({ page, baseURL }) => {
    const failed: string[] = [];
    page.on("response", (response) => {
      if (!response.ok()) failed.push(`${response.status()} ${response.url()}`);
    });
    await page.goto(new URL(`${mount}#/merge`, baseURL).href);
    await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Gộp PDF" }).click();
    const { bytes } = await expectPdfDownload(page);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
    expect(failed).toEqual([]);
  });
}
