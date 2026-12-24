import type { Page } from "@playwright/test";

import { encryptedPdfs, textPdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { validatePdf } from "./support/validate-pdf";

const open = async (page: Page, bytes: Buffer) => {
  await openTool(page, "protect", "Đặt mật khẩu");
  await upload(page, pdfFile("hop-dong.pdf", bytes));
};
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

test("a password locks the file for everyone who does not have it", async ({ page }) => {
  const { bytes: source, tokens } = await textPdf({ pages: 2 });
  await open(page, source);
  await field(page, "Mật khẩu mở tệp").fill("Ổ khóa 1");
  await page.getByRole("button", { name: "Hiện mật khẩu: Mật khẩu mở tệp" }).click();
  await expect(field(page, "Mật khẩu mở tệp")).toHaveValue("Ổ khóa 1");
  await page.getByRole("button", { name: "Đặt mật khẩu", exact: true }).click();
  await expect(page.getByText(/Một số ứng dụng hoặc bàn phím có thể không nhập đúng/)).toBeVisible();
  const { bytes, download } = await expectPdfDownload(page, { password: "Ổ khóa 1" });
  expect(download.suggestedFilename()).toBe("hop-dong_protected.pdf");
  await expect(validatePdf(bytes, { password: "sai" })).rejects.toThrow(/password/i);
  expect((await validatePdf(bytes, { password: "Ổ khóa 1" })).pages.join("")).toContain(tokens[1]);
  // Other tools could not open the result.
  await expect(page.getByRole("button", { name: "Làm tiếp với tệp này" })).toHaveCount(0);
});

test("limits need no password to open the file, and the owner password lifts them", async ({ page }) => {
  await open(page, (await textPdf({ pages: 1 })).bytes);
  await page.getByRole("button", { name: "Giới hạn quyền" }).click();
  await page.locator("label").filter({ hasText: "Sao chép chữ và ảnh" }).click();
  await field(page, "Mật khẩu chủ sở hữu").fill("chu-tep");
  await page.getByRole("button", { name: "Đặt mật khẩu", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Đã giới hạn quyền" })).toBeVisible();
  // Opens without a password.
  const { bytes } = await expectPdfDownload(page);

  await openTool(page, "unlock", "Gỡ mật khẩu");
  await upload(page, pdfFile("gioi-han.pdf", bytes));
  await field(page, "Mật khẩu chủ sở hữu").fill("chu-tep");
  await page.getByRole("button", { name: "Gỡ mật khẩu", exact: true }).click();
  await expectPdfDownload(page);
});

test("the password of a protected file can be changed", async ({ page }) => {
  const { userPassword } = await encryptedPdfs();
  await open(page, userPassword.bytes);
  await field(page, "Mật khẩu hiện tại").fill("nham");
  await field(page, "Mật khẩu mở tệp").fill("moi-tinh");
  await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
  await expect(page.getByText(/Mật khẩu không đúng/)).toBeVisible();
  await field(page, "Mật khẩu hiện tại").fill(userPassword.userPassword);
  await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
  const { bytes } = await expectPdfDownload(page, { password: "moi-tinh" });
  await expect(validatePdf(bytes, { password: userPassword.userPassword })).rejects.toThrow(/password/i);
});
