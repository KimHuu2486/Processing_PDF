// Several files and workflows against the real server, with its limits.
import type { APIRequestContext } from "@playwright/test";
import { unzipSync } from "fflate";

import { damagedPdfs, docx, makePdf } from "../fixtures";
import { downloadBytes, openTool, pdfFile, upload } from "../support/app";
import { addStep } from "../support/states";
import { validatePdf } from "../support/validate-pdf";
import { BACKEND } from "./origin";
import { button, downloadResult, expect, test } from "./support";

const TURN = /^Máy chủ chỉ nhận vài tệp mỗi lần\. Gửi tiếp sau khoảng \d+ phút/;

/** Uses up jobs that the server allows this address in ten minutes. */
async function spend(request: APIRequestContext, address: string, count: number) {
  for (let index = 0; index < count; index += 1) {
    const response = await request.post(`${BACKEND}/v1/jobs/repair`, {
      headers: { "X-Forwarded-For": address },
      multipart: { file: { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("no PDF") } },
    });
    expect(response.status()).not.toBe(429);
  }
}

test("one question names all files, and a failed file does not stop the others", async ({ page, traffic }) => {
  await openTool(page, "word-to-pdf", "Word sang PDF");
  await upload(page, [
    { name: "mot.docx", mimeType: "", buffer: docx(["Một"]) },
    { name: "hong.docx", mimeType: "", buffer: Buffer.from("not a document") },
    { name: "ba.docx", mimeType: "", buffer: docx(["Ba"]) },
  ]);
  await button(page, "Chuyển sang PDF").click();
  const dialog = page.getByRole("alertdialog");
  for (const name of ["mot.docx", "hong.docx", "ba.docx"]) await expect(dialog).toContainText(name);
  await dialog.getByRole("button", { name: "Tải lên và xử lý" }).click();
  await expect(page.getByRole("heading", { name: "Xong 2 tệp, 1 tệp bị lỗi" })).toBeVisible({ timeout: 100_000 });
  await expect(dialog).toHaveCount(0);
  const { bytes } = await downloadBytes(page, button(page, "Tải tất cả (ZIP)"));
  const files = unzipSync(bytes);
  expect(Object.keys(files).sort()).toEqual(["ba.pdf", "mot.pdf"]);
  expect((await validatePdf(Buffer.from(files["ba.pdf"]))).pages[0]).toContain("Ba");
  expect(traffic.count("POST /v1/jobs/word-to-pdf")).toBeGreaterThanOrEqual(2);
});

test("files over the limit of the server wait for their turn and then go on", async ({ page, request, server }) => {
  // The server allows the next job about two minutes after the last one.
  test.setTimeout(260_000);
  await spend(request, server.clientAddress, 4);
  const { truncated } = await damagedPdfs();
  await openTool(page, "repair", "Sửa tệp lỗi");
  await upload(page, [pdfFile("a.pdf", truncated), pdfFile("b.pdf", truncated)]);
  await button(page, "Sửa tệp").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Tải lên và xử lý" }).click();
  await expect(page.getByText(TURN).first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/^Xong, /)).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Đã xong 2 tệp" })).toBeVisible({ timeout: 180_000 });
});

test("cancelling while waiting for a turn keeps the finished files", async ({ page, request, server }) => {
  await spend(request, server.clientAddress, 4);
  await openTool(page, "repair", "Sửa tệp lỗi");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
  await button(page, "Sửa tệp").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Tải lên và xử lý" }).click();
  await expect(page.getByText(TURN).first()).toBeVisible({ timeout: 60_000 });
  await button(page, "Hủy").click();
  await expect(page.getByRole("heading", { name: "Xong 1 tệp, 1 tệp chưa làm" })).toBeVisible();
  await expect(button(page, "Làm các tệp còn lại")).toBeVisible();
});

test("a workflow asks once and names the steps that upload", async ({ page, traffic }) => {
  await openTool(page, "workflows", "Quy trình");
  await addStep(page, "Số trang và đầu, chân trang");
  await addStep(page, "Làm sạch tệp");
  await upload(page, pdfFile("a.pdf", await makePdf(3)));
  await button(page, "Chạy quy trình").click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Các bước cần máy chủ: Làm sạch tệp.");
  await dialog.getByRole("button", { name: "Tải lên và xử lý" }).click();
  const { name, bytes } = await downloadResult(page);
  expect(name).toBe("a_processed.pdf");
  const { pages } = await validatePdf(bytes);
  expect(pages).toHaveLength(3);
  expect(pages[2].trim()).toMatch(/3$/);
  expect(traffic.count(/^POST/)).toBe(1);
});

test("the menu switches uploads off, and workflows say which step cannot run", async ({ page, traffic }) => {
  await openTool(page, "workflows", "Quy trình");
  await addStep(page, "Làm sạch tệp");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("menuitemradio", { name: "Chỉ xử lý trên máy này" }).click();
  await expect(page.getByText(/^Bước này cần tải tệp lên máy chủ/)).toBeVisible();
  await button(page, "Thêm bước").click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Giảm dung lượng" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Làm sạch tệp" })).toHaveCount(0);
  expect(traffic.count(/^POST/)).toBe(0);
});
