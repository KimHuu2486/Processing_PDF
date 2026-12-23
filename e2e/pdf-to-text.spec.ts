import { imagePdf, textPdf } from "./fixtures";
import { downloadBytes, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("lấy chữ để đọc, sao chép và tải xuống", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { bytes: source, tokens } = await textPdf();
  await openTool(page, "pdf-to-text", "PDF sang văn bản");
  await upload(page, pdfFile("tai-lieu.pdf", source));
  await page.getByRole("button", { name: "Lấy chữ" }).click();
  const shown = page.getByRole("region", { name: "Chữ lấy được" });
  for (const token of tokens) await expect(shown).toContainText(token);
  if (browserName === "chromium") {
    await page.getByRole("button", { name: "Sao chép tất cả" }).click();
    await expect(page.getByText("Đã sao chép")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(tokens[2]);
  }
  const { download, bytes } = await downloadBytes(page, page.getByRole("link", { name: "Tải xuống", exact: true }));
  expect(download.suggestedFilename()).toBe("tai-lieu.txt");
  expect(bytes.toString("utf8").split(/\s+/).filter(Boolean)).toEqual(tokens);
});

test("chỉ lấy trang được chọn, và nói rõ khi tệp không có chữ", async ({ page }) => {
  const { bytes: source, tokens } = await textPdf();
  await openTool(page, "pdf-to-text", "PDF sang văn bản");
  await upload(page, pdfFile("tai-lieu.pdf", source));
  await page.getByRole("button", { name: "Thêm tùy chọn" }).click();
  await page.getByRole("textbox", { name: "Trang" }).fill("2");
  await page.getByRole("button", { name: /Một dòng trống/ }).click();
  await page.getByRole("option", { name: /Số trang/ }).click();
  await page.getByRole("button", { name: "Lấy chữ" }).click();
  const { bytes } = await downloadBytes(page, page.getByRole("link", { name: "Tải xuống", exact: true }));
  expect(bytes.toString("utf8")).toBe(`--- 2 ---\n${tokens[1]}\n`);

  await page.getByRole("button", { name: "Làm tệp khác" }).click();
  await upload(page, pdfFile("quet.pdf", (await imagePdf()).bytes));
  await page.getByRole("button", { name: "Lấy chữ" }).click();
  await expect(page.getByRole("alert")).toContainText("Có thể đây là bản quét");
});
