// Every server tool with a real file, a real conversion and a look into the result.
import { strFromU8, unzipSync } from "fflate";

import {
  activeContentPdf,
  damagedPdfs,
  docx,
  encryptedPdfs,
  makePdf,
  pptx,
  tablePdf,
  textPdf,
  tiltedPdf,
  unembeddedFontPdf,
  xlsx,
} from "../fixtures";
import { pdfFile } from "../support/app";
import { validatePdf } from "../support/validate-pdf";
import { BACKEND } from "./origin";
import { button, downloadResult, expect, openWith, start, test } from "./support";

const TEXT = "Đường phố Hà Nội, nghĩa vụ, ưu đãi";
const office = (name: string, buffer: Buffer) => ({ name, mimeType: "", buffer });
const partOf = (bytes: Buffer, name: string) => strFromU8(unzipSync(bytes)[name]);

test("the limits shown on the screens are those of the server", async ({ page, request }) => {
  const { tools, retentionSeconds } = (await (await request.get(`${BACKEND}/v1/capabilities`)).json()) as {
    retentionSeconds: number;
    tools: { id: string; available: boolean; maxBytes: number; maxPages: number }[];
  };
  expect(retentionSeconds).toBeLessThanOrEqual(600);
  const screens = ["repair", "deskew", "word-to-pdf", "excel-to-pdf", "powerpoint-to-pdf", "pdf-to-word", "pdf-to-excel", "pdf-to-html", "pdf-to-pdfa", "sanitize"];
  for (const id of screens) {
    const { available, maxBytes, maxPages } = tools.find((tool) => tool.id === id)!;
    expect(available, id).toBe(true);
    await page.goto(`./#/${id}`);
    await expect(page.getByText(`tối đa ${maxBytes / 1024 / 1024} MB và ${maxPages} trang`), id).toBeVisible();
  }
});

test("repair recovers a cut file and says that something is missing", async ({ page }) => {
  const { truncated } = await damagedPdfs();
  await openWith(page, "repair", "Sửa tệp lỗi", pdfFile("hong.pdf", truncated));
  await start(page, "Sửa tệp");
  const { name, bytes } = await downloadResult(page);
  expect(name).toBe("hong_repaired.pdf");
  expect((await validatePdf(bytes)).pageCount).toBeGreaterThan(0);
  await expect(page.getByText(/Danh sách trang bị hỏng|chỉ khôi phục được một phần|không khôi phục được/).first()).toBeVisible();
  await expect(page.getByText("Tệp và kết quả đã được xóa khỏi máy chủ.")).toBeVisible();
});

test("repair says so when a file is fine", async ({ page }) => {
  await openWith(page, "repair", "Sửa tệp lỗi", pdfFile("tot.pdf", await makePdf(2)));
  await start(page, "Sửa tệp");
  await expect(page.getByRole("heading", { name: "Không tìm thấy lỗi trong tệp" })).toBeVisible({ timeout: 60_000 });
});

test("deskew straightens only the tilted page", async ({ page }) => {
  await openWith(page, "deskew", "Chỉnh thẳng trang", pdfFile("quet.pdf", await tiltedPdf([3, 0])));
  await start(page, "Chỉnh thẳng trang");
  const { bytes } = await downloadResult(page);
  await expect(page.getByRole("heading", { name: "Đã chỉnh thẳng 1 trang" })).toBeVisible();
  await expect(page.getByText("Trang đã chỉnh: 1.")).toBeVisible();
  expect((await validatePdf(bytes)).pages[0]).toContain("quick brown fox");
});

test("Word to PDF keeps Vietnamese text and names what was not loaded", async ({ page }) => {
  await openWith(page, "word-to-pdf", "Word sang PDF", office("Hợp đồng.docx", docx([TEXT, "Trang cuối"], { linkedPicture: true })));
  await start(page, "Chuyển sang PDF");
  const { name, bytes } = await downloadResult(page);
  expect(name).toBe("Hợp đồng.pdf");
  expect((await validatePdf(bytes)).pages[0].normalize("NFC")).toContain(TEXT);
  await expect(page.getByText(/^1 ảnh, tệp hoặc nguồn dữ liệu liên kết/)).toBeVisible();
});

test("Excel to PDF fits all columns on one page when asked", async ({ page }) => {
  const row = Array.from({ length: 30 }, (_, index) => `Cột ${index + 1}`);
  await openWith(page, "excel-to-pdf", "Excel sang PDF", office("bang.xlsx", xlsx([row, row.map((_, index) => index)])));
  await page.locator("label").filter({ hasText: "Vừa chiều ngang một trang" }).click();
  await start(page, "Chuyển sang PDF");
  const { pageCount, pages } = await validatePdf((await downloadResult(page)).bytes);
  expect(pageCount).toBe(1);
  expect(pages[0].normalize("NFC")).toContain("Cột 30");
});

test("PowerPoint to PDF makes one page per slide", async ({ page }) => {
  await openWith(page, "powerpoint-to-pdf", "PowerPoint sang PDF", office("slide.pptx", pptx([TEXT, "Hai"])));
  await start(page, "Chuyển sang PDF");
  const { pageCount, pages } = await validatePdf((await downloadResult(page)).bytes);
  expect(pageCount).toBe(2);
  expect(pages[0].normalize("NFC")).toContain(TEXT);
});

test("PDF to Word gives the text of a file with a password", async ({ page }) => {
  const { tokens } = await textPdf({ pages: 2 });
  const { userPassword } = await encryptedPdfs();
  await openWith(page, "pdf-to-word", "PDF sang Word", pdfFile("khoa.pdf", userPassword.bytes));
  await page.getByLabel("Mật khẩu của tệp").fill("sai");
  await button(page, "Chuyển sang Word").click();
  await expect(page.getByRole("alertdialog")).toContainText("Mật khẩu bạn nhập cũng được gửi kèm");
  await page.getByRole("button", { name: "Tải lên và xử lý" }).click();
  await expect(page.getByText(/Mật khẩu không đúng/)).toBeVisible({ timeout: 60_000 });
  await page.getByLabel("Mật khẩu của tệp").fill(userPassword.userPassword);
  await start(page, "Chuyển sang Word");
  const { name, bytes } = await downloadResult(page);
  expect(name).toBe("khoa.docx");
  expect(partOf(bytes, "word/document.xml")).toContain(tokens[0]);
});

test("PDF to Excel finds the table, and says when there is none", async ({ page }) => {
  const table = [["Ten", "So luong"], ["But chi", "12"], ["Vo", "1,234"]];
  await openWith(page, "pdf-to-excel", "PDF sang Excel", pdfFile("bang.pdf", await tablePdf(table)));
  await start(page, "Lấy bảng ra Excel");
  const { name, bytes } = await downloadResult(page);
  expect(name).toBe("bang.xlsx");
  const parts = unzipSync(bytes);
  const all = Object.entries(parts).filter(([part]) => part.endsWith(".xml")).map(([, data]) => strFromU8(data)).join("");
  for (const text of table.flat()) expect(all).toContain(text);
  await expect(page.getByRole("heading", { name: "Đã lấy 1 bảng, mỗi bảng một trang tính" })).toBeVisible();

  await openWith(page, "pdf-to-word", "PDF sang Word", pdfFile("khac.pdf", await makePdf(1)));
  await openWith(page, "pdf-to-excel", "PDF sang Excel", pdfFile("chu.pdf", await makePdf(1)));
  await start(page, "Lấy bảng ra Excel");
  await expect(page.getByText("Không tìm thấy bảng nào có đường kẻ trong tệp.")).toBeVisible({ timeout: 60_000 });
});

test("PDF to HTML gives one page that loads nothing", async ({ page }) => {
  const { bytes: source, tokens } = await textPdf({ pages: 2 });
  await openWith(page, "pdf-to-html", "PDF sang HTML", pdfFile("bao-cao.pdf", source));
  await start(page, "Chuyển sang HTML");
  const { name, bytes } = await downloadResult(page);
  expect(name).toBe("bao-cao.html");
  const html = bytes.toString("utf8");
  for (const token of tokens) expect(html).toContain(token);
  expect(html).not.toMatch(/<script|src="http|href="http/i);
});

test("PDF to PDF/A offers pictures when a font is missing, and returns a checked file", async ({ page }) => {
  const { bytes: source } = await unembeddedFontPdf();
  await openWith(page, "pdf-to-pdfa", "PDF sang PDF/A", pdfFile("luu.pdf", source));
  await start(page, "Chuyển sang PDF/A");
  await expect(page.getByText(/không chuyển được đúng chuẩn PDF\/A/)).toBeVisible({ timeout: 100_000 });
  await start(page, "Chuyển mỗi trang thành ảnh");
  const { bytes } = await downloadResult(page);
  await validatePdf(bytes);
  expect(bytes.toString("latin1")).toMatch(/pdfaid:part[>="' ]+2/);
  await expect(page.getByText("Tệp đã được kiểm tra và đúng chuẩn PDF/A-2b.")).toBeVisible();
  await expect(page.getByText(/Mỗi trang là một ảnh/)).toBeVisible();
});

test("sanitize removes scripts and lists them", async ({ page }) => {
  const { bytes: source } = await activeContentPdf();
  await openWith(page, "sanitize", "Làm sạch tệp", pdfFile("la.pdf", source));
  await start(page, "Làm sạch tệp");
  const { bytes } = await downloadResult(page);
  await validatePdf(bytes);
  expect(source.toString("latin1")).toContain("/JavaScript");
  expect(bytes.toString("latin1")).not.toMatch(/\/JavaScript|\/Launch/);
  await expect(page.getByText(/^Đã xóa mã JavaScript: \d+$/)).toBeVisible();
});
