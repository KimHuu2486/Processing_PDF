// Tools for passwords and forms with several files, and as steps of a workflow.
import { unzipSync } from "fflate";
import type { Page } from "@playwright/test";

import { encryptedPdfs, formPdf, makePdf } from "./fixtures";
import { downloadBytes, expectPdfDownload, expectZipDownload, openTool, pdfFile, upload } from "./support/app";
import { addStep } from "./support/states";
import { expect, test } from "./support/test";
import { validatePdf } from "./support/validate-pdf";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function locked(page: Page, name: string, password: string) {
  await openTool(page, "protect", "Đặt mật khẩu");
  await upload(page, pdfFile(name, await makePdf(1)));
  await field(page, "Mật khẩu mở tệp").fill(password);
  await button(page, "Đặt mật khẩu").click();
  const { bytes } = await expectPdfDownload(page, { password });
  await button(page, "Làm tệp khác").click();
  return pdfFile(name, bytes);
}

test("one new password locks every file, and limits of a file are not dropped silently", async ({ page }) => {
  await openTool(page, "protect", "Đặt mật khẩu");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(2))]);
  await field(page, "Mật khẩu mở tệp").fill("chung-1");
  await button(page, "Đặt mật khẩu").click();
  await expect(page.getByRole("heading", { name: "Đã xong 2 tệp" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Làm tiếp/ })).toHaveCount(0);
  const { bytes } = await downloadBytes(page, button(page, "Tải tất cả (ZIP)"));
  const files = unzipSync(bytes);
  expect(Object.keys(files).sort()).toEqual(["a_protected.pdf", "b_protected.pdf"]);
  for (const file of Object.values(files)) {
    await expect(validatePdf(Buffer.from(file), { password: "sai" })).rejects.toThrow(/password/i);
    await validatePdf(Buffer.from(file), { password: "chung-1" });
  }
});

test("files with a shared password open together, and the odd one is asked for alone", async ({ page }) => {
  const files = [await locked(page, "a.pdf", "chung"), await locked(page, "b.pdf", "rieng"), await locked(page, "c.pdf", "chung")];
  await openTool(page, "unlock", "Gỡ mật khẩu");
  await upload(page, files);
  await field(page, "Mật khẩu chung của các tệp").fill("chung");
  await button(page, "Gỡ mật khẩu").click();
  await expect(page.getByRole("heading", { name: "Xong 2 tệp, 1 tệp bị lỗi" })).toBeVisible();
  await field(page, "Mật khẩu của b.pdf").fill("rieng");
  await button(page, "Thử lại tệp lỗi").click();
  await expect(page.getByRole("heading", { name: "Đã xong 3 tệp" })).toBeVisible();
  // Opens without passwords.
  expect(Object.keys(await expectZipDownload(page)).sort()).toEqual(["a_unlocked.pdf", "b_unlocked.pdf", "c_unlocked.pdf"]);
});

test("forms are flattened together, and one without fields says so", async ({ page }) => {
  const { bytes, value } = await formPdf();
  await openTool(page, "flatten", "Cố định nội dung");
  await upload(page, [pdfFile("don.pdf", bytes), pdfFile("trong.pdf", await makePdf(1))]);
  await button(page, "Cố định nội dung").click();
  await expect(page.getByRole("heading", { name: "Xong 1 tệp, 1 tệp bị lỗi" })).toBeVisible();
  await expect(page.getByText("Tệp này không có ô điền hay ghi chú thuộc loại đã chọn.").first()).toBeVisible();
  expect((await expectPdfDownload(page)).pages.join("")).toContain(value);
});

test("a workflow unlocks, numbers and locks again without storing a password", async ({ page }) => {
  const { userPassword } = await encryptedPdfs();
  await openTool(page, "workflows", "Quy trình");
  for (const name of ["Gỡ mật khẩu", "Số trang và đầu, chân trang", "Đặt mật khẩu"]) await addStep(page, name);
  await page.getByRole("textbox", { name: "Tên quy trình" }).fill("Đổi khóa");
  await upload(page, pdfFile("khoa.pdf", userPassword.bytes));
  await field(page, "Mật khẩu của khoa.pdf").fill(userPassword.userPassword);
  await field(page, "Mật khẩu mở tệp").fill("moi-tinh");
  await button(page, "Lưu").click();
  await expect(page.getByText("Đã lưu trên máy này.")).toBeVisible();
  await button(page, "Chạy quy trình").click();
  const { bytes } = await expectPdfDownload(page, { password: "moi-tinh" });
  expect((await validatePdf(bytes, { password: "moi-tinh" })).pages[0].trim()).toMatch(/1$/);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).toContain("protect");
  expect(stored).not.toContain("moi-tinh");
  expect(stored).not.toContain(userPassword.userPassword);
});
