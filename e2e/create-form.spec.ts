import { PDFCheckBox, PDFDocument, PDFDropdown, PDFRadioGroup, PDFTextField } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";

import { formPdf, makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { expect, test } from "./support/test";

const open = async (page: Page, bytes: Buffer) => {
  await openTool(page, "create-form", "Tạo biểu mẫu");
  await upload(page, pdfFile("don.pdf", bytes));
  await expect(page.locator("canvas").first()).toBeVisible();
};
const add = (page: Page, kind: string) => page.getByRole("radio", { name: kind, exact: true }).click();
const create = async (page: Page) => {
  await page.getByRole("button", { name: "Tạo biểu mẫu", exact: true }).click();
  return PDFDocument.load((await expectPdfDownload(page)).bytes);
};

test("new fields work in the downloaded file, where they were put", async ({ page }) => {
  await open(page, await makePdf(2));
  await add(page, "Ô chữ");
  await page.getByRole("textbox", { name: "Tên ô" }).fill("Họ tên");
  await page.getByRole("button", { name: "Ô chữ: Họ tên" }).focus();
  for (let presses = 0; presses < 5; presses += 1) await page.keyboard.press("Shift+ArrowUp");
  const layer = (await page.locator("[data-page-objects]").boundingBox())!;
  const box = (await page.getByRole("button", { name: "Ô chữ: Họ tên" }).boundingBox())!;
  await add(page, "Ô tích");
  await page.getByRole("button", { name: "Trang sau" }).click();
  await add(page, "Thả xuống");
  await page.getByRole("textbox", { name: "Các lựa chọn" }).fill("Huế\nHà Nội");
  await add(page, "Chọn một");
  const document = await create(page);
  const form = document.getForm();
  expect(form.getFields().map((field) => field.getName())).toEqual(["Họ tên", "Ô tích 1", "Danh sách thả 1", "Chọn một 1"]);
  const text = form.getField("Họ tên") as PDFTextField;
  expect(text).toBeInstanceOf(PDFTextField);
  const { x, y, height } = text.acroField.getWidgets()[0].getRectangle();
  const scale = 420 / layer.width;
  expect(Math.abs(x - (box.x - layer.x) * scale)).toBeLessThan(1.5);
  expect(Math.abs(595 - y - height - (box.y - layer.y) * scale)).toBeLessThan(1.5);
  expect(form.getField("Ô tích 1")).toBeInstanceOf(PDFCheckBox);
  expect((form.getField("Danh sách thả 1") as PDFDropdown).getOptions()).toEqual(["Huế", "Hà Nội"]);
  expect((form.getField("Chọn một 1") as PDFRadioGroup).acroField.getWidgets()).toHaveLength(2);
});

test("fields of the file stay, and their names are not taken again", async ({ page }) => {
  const { bytes, names } = await formPdf();
  await open(page, bytes);
  await expect(page.getByRole("button", { name: "Tạo biểu mẫu", exact: true })).toBeVisible();
  await add(page, "Ô chữ");
  const name = page.getByRole("textbox", { name: "Tên ô" });
  await name.fill(names.text);
  await expect(page.getByText(`Tên ô ${names.text} đã được dùng. Hãy đặt tên khác.`).first()).toBeVisible();
  await name.fill("Địa chỉ");
  const form = (await create(page)).getForm();
  expect(form.getFields().map((field) => field.getName()).sort()).toEqual([...Object.values(names), "Địa chỉ"].sort());
});

test("the settings of a field do not make the whole screen scroll", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, await makePdf(1));
  await add(page, "Thả xuống");
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
});
