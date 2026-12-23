// Page actions shared by the tool specs.
import type { Download, Page } from "@playwright/test";

import { makePng } from "../fixtures";
import { expect } from "./test";
import { validatePdf } from "./validate-pdf";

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

/** Downloads the result and runs it through validatePdf before returning its bytes. */
export async function expectPdfDownload(page: Page): Promise<{ download: Download; bytes: Buffer }> {
  const link = page.getByRole("link", { name: /^Tải (PDF )?xuống$/ });
  await expect(link).toBeVisible({ timeout: 20_000 });
  const downloadPromise = page.waitForEvent("download");
  await link.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
  const bytes = Buffer.concat(chunks);
  expect(bytes.subarray(0, 4).toString("ascii")).toBe("%PDF");
  await validatePdf(bytes);
  return { download, bytes };
}

/** Runs an action of a file row, which narrow screens keep in the menu of the row. */
export async function rowAction(page: Page, name: string, action: string) {
  const direct = page.getByRole("button", { name: `${action}: ${name}`, exact: true });
  if (await direct.isVisible()) return direct.click();
  await page.getByRole("button", { name: `Thao tác khác với ${name}` }).click();
  await page.getByRole("menuitem", { name: action }).click();
}

/** Narrow screens keep the remove action in the menu of the row. */
export async function removeFile(page: Page, name: string) {
  const direct = page.getByRole("button", { name: `Bỏ ${name}`, exact: true });
  if (await direct.isVisible()) return direct.click();
  await page.getByRole("button", { name: `Thao tác khác với ${name}` }).click();
  await page.getByRole("menuitem", { name: "Bỏ tệp" }).click();
}
