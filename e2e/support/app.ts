// Page actions shared by the tool specs.
import { PDFDocument } from "@cantoo/pdf-lib";
import type { Download, Locator, Page } from "@playwright/test";
import { unzipSync } from "fflate";

import { makePng } from "../fixtures";
import { expect } from "./test";
import { validatePdf, type PdfReport } from "./validate-pdf";

export type UploadFile = { name: string; mimeType: string; buffer: Buffer };

export function pdfFile(name: string, buffer: Buffer): UploadFile {
  return { name, mimeType: "application/pdf", buffer };
}

export function pngFile(name: string, buffer = makePng()): UploadFile {
  return { name, mimeType: "image/png", buffer };
}

export function jpegFile(name: string, buffer: Buffer): UploadFile {
  return { name, mimeType: "image/jpeg", buffer };
}

export function fitsViewport(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

export async function openTool(page: Page, route: string, title: string) {
  await page.goto(`./#/${route}`);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect.poll(() => fitsViewport(page)).toBe(true);
}

export async function upload(page: Page, files: UploadFile | UploadFile[]) {
  await page.locator('input[type="file"]').first().setInputFiles(files);
}

/** Bytes of what a link or button downloads. */
export async function downloadBytes(page: Page, control: Locator): Promise<{ download: Download; bytes: Buffer }> {
  await expect(control).toBeVisible({ timeout: 20_000 });
  const downloadPromise = page.waitForEvent("download");
  await control.click();
  const download = await downloadPromise;
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
  return { download, bytes: Buffer.concat(chunks) };
}

/** Downloads a result of several PDF files. Returns the text of each page by file name, without line ends. */
export async function expectZipDownload(page: Page): Promise<Record<string, string[]>> {
  const { bytes } = await downloadBytes(page, page.getByRole("button", { name: "Tải tất cả (ZIP)" }));
  const entries = Object.entries(unzipSync(bytes));
  return Object.fromEntries(
    await Promise.all(entries.map(async ([name, file]) => [name, textOf(await validatePdf(Buffer.from(file)))] as const)),
  );
}

/** The text of each page, trimmed. */
export const textOf = ({ pages }: PdfReport) => pages.map((text) => text.trim());

/** Downloads the result and runs it through validatePdf before returning its bytes and text. */
export async function expectPdfDownload(
  page: Page,
  { password }: { password?: string } = {},
): Promise<{ download: Download; bytes: Buffer; pages: string[] }> {
  const link = page.getByRole("link", { name: "Tải xuống", exact: true });
  const { download, bytes } = await downloadBytes(page, link);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  expect(bytes.subarray(0, 4).toString("ascii")).toBe("%PDF");
  return { download, bytes, pages: textOf(await validatePdf(bytes, { password })) };
}

/** Runs an action of a file row, which narrow screens keep in the menu of the row. */
export async function rowAction(page: Page, name: string, action: string) {
  const direct = page.getByRole("button", { name: `${action}: ${name}`, exact: true });
  if (await direct.isVisible()) return direct.click();
  await page.getByRole("button", { name: `Thao tác khác với ${name}` }).click();
  await page.getByRole("menuitem", { name: action }).click();
}

/** Selects or deselects a page of a page grid by its position. */
export async function togglePage(page: Page, position: number) {
  await page.getByRole("option", { name: new RegExp(`^Trang ${position} trên`) }).click();
}

/** Opens the settings where narrow screens keep them in a sheet. Returns a function that closes it. */
export async function openSettings(page: Page) {
  const button = page.getByRole("button", { name: "Tùy chọn", exact: true });
  if (!(await button.isVisible())) return async () => {};
  await button.click();
  const sheet = page.getByRole("dialog", { name: "Tùy chọn" });
  await expect(sheet).toBeVisible();
  return async () => {
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  };
}

/** Narrow screens keep the remove action in the menu of the row. */
export async function removeFile(page: Page, name: string) {
  const direct = page.getByRole("button", { name: `Bỏ ${name}`, exact: true });
  if (await direct.isVisible()) return direct.click();
  await page.getByRole("button", { name: `Thao tác khác với ${name}` }).click();
  await page.getByRole("menuitem", { name: "Bỏ tệp" }).click();
}

/** Width and height of each page in points, rounded. */
export async function pageSizes(bytes: Buffer): Promise<[number, number][]> {
  const document = await PDFDocument.load(bytes);
  return document.getPages().map((page) => [Math.round(page.getWidth()), Math.round(page.getHeight())]);
}

/** Picks an option of a segmented control, by clicking what the user sees. */
export async function choose(page: Page, option: string): Promise<void> {
  await page.locator("label").filter({ has: page.getByRole("radio", { name: option, exact: true }) }).click();
}

/** Counts calls of the print dialog on the page's frame instead of opening it. */
export async function holdPrinting(page: Page): Promise<void> {
  await page.locator("iframe").evaluate((frame) => {
    (frame as HTMLIFrameElement).contentWindow!.print = () => {
      frame.dataset.printed = `${Number(frame.dataset.printed ?? 0) + 1}`;
    };
  });
}
