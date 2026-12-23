import { readFile } from "node:fs/promises";

import { PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";

import { formPdf, makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { validatePdf } from "./support/validate-pdf";

const open = async (page: Page, bytes: Buffer, query = "") => {
  await openTool(page, `fill-form${query}`, "Điền biểu mẫu");
  await upload(page, pdfFile("don.pdf", bytes));
  await expect(page.getByRole("button", { name: "Lưu biểu mẫu", exact: true })).toBeVisible();
};
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Lưu biểu mẫu", exact: true }).click();
  return (await expectPdfDownload(page)).bytes;
};
const menu = async (page: Page, item: string) => {
  await page.getByRole("banner").getByRole("button", { name: "Thao tác khác" }).click();
  await page.getByRole("menuitem", { name: item }).click();
};
/** The control of a field: on the page, or below it on phones. */
async function fillText(page: Page, isMobile: boolean, name: string, value: string) {
  if (!isMobile) return page.getByRole("textbox", { name }).fill(value);
  await page.getByRole("button", { name: `Điền ô ${name}` }).click();
  await page.getByRole("textbox", { name: "Nội dung" }).fill(value);
}
const valueOf = async (bytes: Buffer, name: string) => (await PDFDocument.load(bytes)).getForm().getTextField(name).getText();

test("fields are filled in on their page and show in the saved file", async ({ page, isMobile }) => {
  const { bytes: source, names } = await formPdf();
  await open(page, source);
  // The control lies over its field: 40 from the left and 51 from the top, on 420 points of width.
  const layer = (await page.locator("[data-page-fields]").boundingBox())!;
  const box = (await page.locator("[data-field$=hoTen]").boundingBox())!;
  expect(((box.x - layer.x) * 420) / layer.width).toBeCloseTo(40, -1);
  expect(((box.y - layer.y) * 420) / layer.width).toBeCloseTo(51, -1);
  await fillText(page, isMobile, names.text, "Nguyễn Thị Phương");
  await page.locator(`[data-field$=${names.checkbox}]`).click();
  await page.locator(`[data-field="0:${names.radio}"]`).click();
  const bytes = await save(page);
  expect((await validatePdf(bytes)).pages[0].normalize("NFC")).toContain("Nguyễn Thị Phương");
  const form = (await PDFDocument.load(bytes)).getForm();
  expect(form.getCheckBox(names.checkbox).isChecked()).toBe(false);
  expect(form.getRadioGroup(names.radio).getSelected()).toBe("nam");
  expect(form.getTextField(names.required).getText()).toBe("Đà Nẵng");
});

test("the Tab key goes through the form", async ({ page, isMobile, browserName }) => {
  test.skip(isMobile || browserName === "webkit", "needs a keyboard that reaches every control");
  const { bytes, names, value } = await formPdf();
  await open(page, bytes);
  await page.getByRole("textbox", { name: names.text }).focus();
  await expect(page.getByRole("textbox", { name: names.text })).toHaveValue(value);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: names.required })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: names.checkbox })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: `${names.radio}: nam` })).toBeChecked();
});

test("data goes out to a file and into another copy of the form", async ({ page, isMobile }) => {
  const { bytes: source, names } = await formPdf();
  await open(page, source);
  await fillText(page, isMobile, names.text, "Lê Văn Đức");
  const exportAs = async (format: string) => {
    await menu(page, "Xuất dữ liệu");
    await page.getByRole("dialog").locator("label").filter({ hasText: new RegExp(`^${format}$`) }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Tải dữ liệu xuống" }).click();
    return readFile(await (await download).path());
  };
  const json = await exportAs("JSON");
  expect(JSON.stringify(JSON.parse(json.toString()))).toContain("Lê Văn Đức");
  expect((await exportAs("CSV")).toString()).toContain("Lê Văn Đức");

  await page.goto("about:blank");
  await open(page, source, "?action=import");
  await page.getByRole("dialog").locator('input[type="file"]').setInputFiles({ name: "du-lieu.json", mimeType: "application/json", buffer: json });
  await expect(page.getByText("Đã nhập dữ liệu, 1 ô thay đổi.")).toBeVisible();
  expect(await valueOf(await save(page), names.text)).toBe("Lê Văn Đức");
});

test("resetting brings the original values back", async ({ page }) => {
  const { bytes, names } = await formPdf();
  const document = await PDFDocument.load(bytes);
  document.getForm().getTextField(names.text).acroField.dict.set(PDFName.of("DV"), PDFString.of("Mac dinh"));
  await open(page, Buffer.from(await document.save({ updateFieldAppearances: false })));
  await menu(page, "Đặt lại biểu mẫu");
  await expect(page.getByText(/^Đã đưa \d ô về giá trị ban đầu\.$/)).toBeVisible();
  const reset = await save(page);
  expect(await valueOf(reset, names.text)).toBe("Mac dinh");
  expect((await PDFDocument.load(reset)).getForm().getCheckBox(names.checkbox).isChecked()).toBe(false);
});

test("a file without a form says so", async ({ page }) => {
  await openTool(page, "fill-form", "Điền biểu mẫu");
  await upload(page, pdfFile("trong.pdf", await makePdf(1)));
  await expect(page.getByText("Tệp này không có ô điền nào.")).toBeVisible();
});
