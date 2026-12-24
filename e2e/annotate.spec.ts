import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";

import { renderPage } from "../src/test/pdfTools";
import { imagePdf, makePdf, mixedGeometryPdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, upload } from "./support/app";
import { screenDifference } from "./support/compare";
import { drawOnPage } from "./support/states";
import { expect, test } from "./support/test";
import { center, touchDrag } from "./support/touch";

const open = async (page: Page, bytes: Buffer | Uint8Array) => {
  await openTool(page, "annotate", "Ghi chú PDF");
  await upload(page, pdfFile("tai-lieu.pdf", Buffer.from(bytes)));
  await expect(page.locator("canvas").first()).toBeVisible();
};
/** Phones keep the last tools in a menu. */
const tool = async (page: Page, name: string) => {
  const direct = page.getByRole("radio", { name, exact: true });
  if (await direct.isVisible()) return direct.click();
  await page.getByRole("button", { name: "Thao tác khác", exact: true }).last().click();
  await page.getByRole("menuitem", { name }).click();
};
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Lưu PDF", exact: true }).click();
  return (await expectPdfDownload(page)).bytes;
};
const annotationsOf = async (bytes: Uint8Array, index = 0) => {
  const document = await PDFDocument.load(bytes);
  return (document.getPage(index).node.Annots()?.asArray() ?? []).map((ref) => document.context.lookup(ref, PDFDict));
};
const text = (dict: PDFDict, key: string) => (dict.lookup(PDFName.of(key)) as PDFString | undefined)?.decodeText();
const kinds = (dicts: PDFDict[]) => dicts.map((dict) => dict.lookup(PDFName.of("Subtype"), PDFName).decodeText());
type Rgb = [number, number, number];
const isYellow = ([r, g, b]: Rgb) => r > 230 && g > 200 && b < 120;
const isBlue = ([r, g, b]: Rgb) => b > 120 && r < 70 && g < 110;

/** A square with a reply, a highlight and a note, as other programs write them. */
async function annotatedPdf() {
  const document = await PDFDocument.create();
  const page = document.addPage([420, 595]);
  const { context } = document;
  const add = (values: Record<string, unknown>) => {
    const ref = context.register(context.obj({ Type: "Annot", F: 4, ...values } as never));
    page.node.addAnnot(ref);
    return ref;
  };
  const look = context.register(context.stream("1 0 0 RG 2 w 1 1 98 48 re S", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 50] }));
  const square = add({ Subtype: "Square", Rect: [50, 400, 150, 450], C: [1, 0, 0], AP: { N: look }, Contents: PDFString.of("Khung"), Custom: PDFString.of("rieng") });
  add({ Subtype: "Text", F: 30, Rect: [0, 0, 20, 20], IRT: square, Contents: PDFString.of("tra loi") });
  add({ Subtype: "Highlight", Rect: [50, 300, 250, 330], QuadPoints: [50, 330, 250, 330, 50, 300, 250, 300], C: [1, 1, 0], Contents: PDFString.of("Cu") });
  add({ Subtype: "Text", Rect: [300, 500, 320, 520], C: [1, 0.8, 0], Contents: PDFString.of("Nho") });
  return Buffer.from(await document.save());
}

test("marks look the same in the file as on screen", async ({ page, isMobile, browserName }) => {
  await open(page, await makePdf(1));
  // The whole page has to be in view for its picture.
  if (!isMobile) await page.getByRole("button", { name: "Thu nhỏ" }).click();
  await tool(page, "Tô sáng");
  await expect(page.getByText(/Kéo qua chữ trên trang/)).toBeVisible();
  // Along the words of the page.
  await drawOnPage(page, [0.09, 0.08, 0.32, 0.085]);
  await expect(page.getByRole("button", { name: "Tô sáng 1" })).toBeVisible();
  await tool(page, "Vẽ");
  await drawOnPage(page, [0.2, 0.3, 0.6, 0.4]);
  await tool(page, "Ghi chú");
  await page.getByRole("button", { name: "Thêm vào giữa trang" }).click();
  await page.getByRole("textbox", { name: "Nội dung ghi chú" }).fill("Cần xem lại\nđoạn này");
  const bytes = await save(page);
  const dicts = await annotationsOf(bytes);
  expect(kinds(dicts)).toEqual(["Highlight", "Ink", "Text"]);
  expect(text(dicts[2], "Contents")).toBe("Cần xem lại\nđoạn này");
  expect(dicts.every((dict) => dict.lookup(PDFName.of("AP"), PDFDict).has(PDFName.of("N")))).toBe(true);
  const raster = await renderPage(bytes);
  expect(raster.boundsOf(isYellow)).not.toBeNull();
  expect(raster.boundsOf(isBlue)).not.toBeNull();
  if (browserName === "chromium" && !isMobile) expect(await screenDifference(page, bytes, 420)).toBeLessThan(30);
});

test("lists, changes and removes what the file has, and keeps the rest", async ({ page, isMobile }) => {
  await open(page, await annotatedPdf());
  if (isMobile) {
    await page.getByRole("button", { name: "Thao tác khác", exact: true }).first().click();
    await page.getByRole("menuitem", { name: "Mọi ghi chú" }).click();
  }
  const list = isMobile ? page.getByRole("dialog") : page.getByRole("region", { name: "Mọi ghi chú" });
  await list.getByRole("button", { name: "Tô sáng 1: Cu" }).click();
  await page.getByRole("textbox", { name: /^Lời ghi chú/ }).fill("Mới");
  const note = page.locator("[data-page-objects]").getByRole("button", { name: "Ghi chú 1: Nho" });
  await note.focus();
  await page.keyboard.press("Delete");
  await expect(note).toHaveCount(0);
  const bytes = await save(page);
  const dicts = await annotationsOf(bytes);
  expect(kinds(dicts)).toEqual(["Square", "Text", "Highlight"]);
  expect(text(dicts[0], "Custom")).toBe("rieng");
  expect(text(dicts[1], "Contents")).toBe("tra loi");
  expect(text(dicts[2], "Contents")).toBe("Mới");
});

test("a changed annotation of the file is shown once, in its new look", async ({ page, isMobile, browserName }) => {
  test.skip(isMobile || browserName !== "chromium", "compares pictures");
  await open(page, await annotatedPdf());
  await page.getByRole("button", { name: "Thu nhỏ" }).click();
  // Every reader has a picture of its own for the notes of others.
  await page.locator("[data-page-objects]").getByRole("button", { name: "Ghi chú 1: Nho" }).focus();
  await page.keyboard.press("Delete");
  const mark = page.locator("[data-page-objects]").getByRole("button", { name: "Tô sáng 1: Cu" });
  await mark.focus();
  for (let index = 0; index < 5; index += 1) await page.keyboard.press("Shift+ArrowDown");
  const bytes = await save(page);
  const [, , highlight] = await annotationsOf(bytes);
  const rect = highlight.lookup(PDFName.of("Rect"), PDFArray).asRectangle();
  expect(rect.y).toBeLessThan(290);
  expect(await screenDifference(page, bytes, 420)).toBeLessThan(30);
});

test("marks areas where a page has no text, also on turned and cropped pages", async ({ page }) => {
  const source = await mixedGeometryPdf();
  const count = (await PDFDocument.load(source.bytes)).getPageCount();
  await open(page, source.bytes);
  for (let index = 0; index < count; index += 1) {
    if (index > 0) await page.getByRole("button", { name: "Trang sau" }).click();
    await expect(page.getByRole("region", { name: new RegExp(`^Trang ${index + 1} `) })).toBeVisible();
    await tool(page, "Tô sáng");
    const area = page.getByRole("radio", { name: "Vùng tự do" });
    await expect(area.or(page.getByText(/không có chữ chọn được/))).toBeVisible();
    if (await area.isVisible()) await page.locator("label", { hasText: "Vùng tự do" }).click();
    await page.waitForTimeout(100);
    await drawOnPage(page, [0.3, 0.3, 0.6, 0.5]);
    await expect(page.locator("[data-object]")).toHaveCount(1);
  }
  const bytes = await save(page);
  for (let index = 1; index <= count; index += 1) {
    const raster = await renderPage(bytes, index);
    const yellow = raster.boundsOf(isYellow)!;
    expect(Math.abs(yellow.left / raster.width - 0.3), `page ${index}`).toBeLessThan(0.02);
    expect(Math.abs(yellow.bottom / raster.height - 0.5), `page ${index}`).toBeLessThan(0.02);
  }
});

test("says so when a page is a picture", async ({ page }) => {
  await open(page, (await imagePdf()).bytes);
  await tool(page, "Tô sáng");
  await expect(page.getByText(/Trang này không có chữ chọn được/)).toBeVisible();
});

test("marks, moves, resizes and removes from the keyboard", async ({ page, isMobile }) => {
  test.skip(isMobile, "no keyboard");
  await open(page, await makePdf(2));
  await tool(page, "Gạch chân");
  await page.getByRole("button", { name: "Tìm chữ để đánh dấu" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Chữ cần tìm" })).toBeFocused();
  await page.keyboard.type("zzz");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Đánh dấu mọi chỗ" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Không tìm thấy chữ này trong tài liệu.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Tìm chữ để đánh dấu" }).press("Enter");
  await page.keyboard.type("trang");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Đã đánh dấu 2 chỗ.")).toBeVisible();
  const mark = page.locator("[data-page-objects]").getByRole("button", { name: "Gạch chân 1" });
  const start = (await mark.boundingBox())!;
  await mark.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Alt+Shift+ArrowRight");
  const moved = (await mark.boundingBox())!;
  expect(moved.x).toBeGreaterThan(start.x + 5);
  expect(moved.width).toBeGreaterThan(start.width + 5);
  await page.keyboard.press("Delete");
  await expect(mark).toHaveCount(0);
  await page.getByRole("button", { name: "Hoàn tác" }).click();
  await expect(mark).toBeVisible();
});

test("asks before unsaved work is lost", async ({ page }) => {
  await open(page, await makePdf(1));
  await tool(page, "Vẽ");
  await drawOnPage(page, [0.2, 0.3, 0.6, 0.4]);
  await expect(page.locator("[data-object]")).toHaveCount(1);
  await page.evaluate(() => { window.location.hash = "#/merge"; });
  await expect(page.getByRole("alertdialog")).toBeVisible();
});

test("a finger draws and marks with a tool, and scrolls without one", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "needs touch");
  await open(page, await makePdf(1));
  const layer = page.locator("[data-page-objects]");
  const at = async (x: number, y: number) => {
    const box = (await layer.boundingBox())!;
    return { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y) };
  };
  await tool(page, "Vẽ");
  await touchDrag(page, await at(0.2, 0.2), await at(0.6, 0.3));
  await expect(page.locator("[data-object]")).toHaveCount(1);
  await tool(page, "Chọn");
  const region = page.getByRole("region", { name: /^Trang 1/ });
  const scrolled = () => region.evaluate((element) => element.scrollTop);
  const before = await scrolled();
  const box = (await region.boundingBox())!;
  const from = center(box);
  await touchDrag(page, from, { x: from.x, y: from.y - 100 });
  await expect(page.locator("[data-object]")).toHaveCount(1);
  expect(await scrolled()).toBeGreaterThanOrEqual(before);
});
