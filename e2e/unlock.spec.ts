import { encryptedPdfs, makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { validatePdf } from "./support/validate-pdf";

test("the right password makes a file that opens without one", async ({ page }) => {
  const { userPassword } = await encryptedPdfs();
  await openTool(page, "unlock", "Gỡ mật khẩu");
  await upload(page, pdfFile("khoa.pdf", userPassword.bytes));
  const field = page.getByLabel("Mật khẩu của tệp", { exact: true });
  await field.fill("sai");
  await page.getByRole("button", { name: "Gỡ mật khẩu", exact: true }).click();
  await expect(page.getByText(/Mật khẩu không đúng/)).toBeVisible();
  await field.fill(userPassword.userPassword);
  await page.getByRole("button", { name: "Gỡ mật khẩu", exact: true }).click();
  const { bytes, download } = await expectPdfDownload(page);
  expect(download.suggestedFilename()).toBe("khoa_unlocked.pdf");
  const original = await validatePdf(userPassword.bytes, { password: userPassword.userPassword });
  expect(await validatePdf(bytes)).toEqual(original);
  expect(bytes.includes("/Encrypt")).toBe(false);
});

test("a file without a password is not opened", async ({ page }) => {
  await openTool(page, "unlock", "Gỡ mật khẩu");
  await upload(page, pdfFile("thuong.pdf", await makePdf(1)));
  await expect(page.getByText(/Tệp này không có mật khẩu hay giới hạn nào/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Chọn các tệp" })).toBeVisible();
});
