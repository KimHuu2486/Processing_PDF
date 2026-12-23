import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, togglePage, upload } from "./support/app";
import { expect, test } from "./support/test";

test("the selected pages become a new file", async ({ page }) => {
  await openTool(page, "extract-pages", "Trích trang");
  await upload(page, pdfFile("nguon.pdf", await makePdf(4)));
  await togglePage(page, 4);
  await togglePage(page, 2);
  await page.getByRole("button", { name: "Lưu 2 trang" }).click();
  const { pages, download } = await expectPdfDownload(page);
  expect(pages).toEqual(["Trang thu 2", "Trang thu 4"]);
  expect(download.suggestedFilename()).toBe("nguon_extracted.pdf");
});
