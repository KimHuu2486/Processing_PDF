// Every route in its empty and loaded states, for layout and accessibility specs.
import type { Page } from "@playwright/test";

import { makePdf, makePng } from "../fixtures";
import { pdfFile, pngFile, upload } from "./app";
import { expect } from "./test";

export interface Route {
  route: string;
  title: string;
  titleEn: string;
  /** Primary button of the empty state. */
  picker: string;
  /** Present for tools: what a loaded state consists of. */
  loaded?: {
    /** Name of the main button, as the source of a regular expression. */
    action: string;
    actionEn: string;
    kind: "pdf" | "image";
    files: number;
    /** What the user does before the action works, such as selecting a page. */
    prepare?: (page: Page) => Promise<void>;
    /** The result is several files, saved together. */
    hasSeveralResults?: boolean;
    /** The tool only shows the file, so there is nothing to run or to save. */
    hasNoResult?: boolean;
  };
}

async function moveCropCorner(page: Page) {
  await page.getByRole("button", { name: /^(Góc trên bên trái|Top left corner)$/ }).focus();
  await page.keyboard.press("Shift+ArrowDown");
}

const selectFirstPage = (page: Page) => page.getByRole("option").first().click();
const rotateAll = (page: Page) => page.getByRole("button", { name: /^(Xoay phải|Rotate right)$/ }).click();

export const routes: Route[] = [
  { route: "", title: "Công cụ PDF", titleEn: "PDF tools", picker: "Mở tệp" },
  { route: "merge", title: "Gộp PDF", titleEn: "Merge PDF", picker: "Chọn các tệp", loaded: { action: "Gộp PDF", actionEn: "Merge PDF", kind: "pdf", files: 2 } },
  { route: "split", title: "Tách PDF", titleEn: "Split PDF", picker: "Chọn tệp", loaded: { action: "Tách PDF", actionEn: "Split PDF", kind: "pdf", files: 1, hasSeveralResults: true } },
  { route: "extract-pages", title: "Trích trang", titleEn: "Extract pages", picker: "Chọn tệp", loaded: { action: "Lưu (\\d+ )?trang", actionEn: "Save (\\d+ )?pages?", kind: "pdf", files: 1, prepare: selectFirstPage } },
  { route: "remove-pages", title: "Xóa trang", titleEn: "Remove pages", picker: "Chọn tệp", loaded: { action: "Xóa (\\d+ )?trang", actionEn: "Delete (\\d+ )?pages?", kind: "pdf", files: 1, prepare: selectFirstPage } },
  { route: "rotate", title: "Xoay trang", titleEn: "Rotate pages", picker: "Chọn tệp", loaded: { action: "Lưu PDF", actionEn: "Save PDF", kind: "pdf", files: 1, prepare: rotateAll } },
  { route: "organize", title: "Sắp xếp trang", titleEn: "Organize pages", picker: "Chọn tệp", loaded: { action: "Lưu PDF", actionEn: "Save PDF", kind: "pdf", files: 1 } },
  { route: "page-numbers", title: "Số trang và đầu, chân trang", titleEn: "Page numbers, header and footer", picker: "Chọn tệp", loaded: { action: "Thêm số trang", actionEn: "Add page numbers", kind: "pdf", files: 1 } },
  { route: "page-numbers?mode=header-footer", title: "Số trang và đầu, chân trang", titleEn: "Page numbers, header and footer", picker: "Chọn tệp", loaded: { action: "Thêm đầu và chân trang", actionEn: "Add header and footer", kind: "pdf", files: 1 } },
  { route: "watermark", title: "Hình mờ và nền", titleEn: "Watermark and background", picker: "Chọn tệp", loaded: { action: "Thêm hình mờ", actionEn: "Add watermark", kind: "pdf", files: 1 } },
  { route: "watermark?mode=background", title: "Hình mờ và nền", titleEn: "Watermark and background", picker: "Chọn tệp", loaded: { action: "Thêm nền", actionEn: "Add background", kind: "pdf", files: 1 } },
  { route: "page-size", title: "Khổ giấy và lề", titleEn: "Page size and margins", picker: "Chọn tệp", loaded: { action: "Đổi khổ giấy", actionEn: "Change paper size", kind: "pdf", files: 1 } },
  { route: "page-size?mode=margins", title: "Khổ giấy và lề", titleEn: "Page size and margins", picker: "Chọn tệp", loaded: { action: "Thêm lề", actionEn: "Add margins", kind: "pdf", files: 1 } },
  { route: "page-layout", title: "Bố cục in", titleEn: "Print layout", picker: "Chọn tệp", loaded: { action: "Xếp trang", actionEn: "Arrange pages", kind: "pdf", files: 1 } },
  { route: "page-layout?mode=booklet", title: "Bố cục in", titleEn: "Print layout", picker: "Chọn tệp", loaded: { action: "Tạo sổ gấp", actionEn: "Create booklet", kind: "pdf", files: 1 } },
  { route: "page-layout?mode=halves", title: "Bố cục in", titleEn: "Print layout", picker: "Chọn tệp", loaded: { action: "Cắt đôi trang", actionEn: "Split pages", kind: "pdf", files: 1 } },
  { route: "viewer", title: "Xem PDF", titleEn: "View PDF", picker: "Chọn tệp", loaded: { action: "In", actionEn: "Print", kind: "pdf", files: 1, hasNoResult: true } },
  { route: "images-to-pdf", title: "Ảnh sang PDF", titleEn: "Images to PDF", picker: "Chọn ảnh", loaded: { action: "Tạo PDF", actionEn: "Create PDF", kind: "image", files: 1 } },
  { route: "scan-to-pdf", title: "Quét sang PDF", titleEn: "Scan to PDF", picker: "Chọn ảnh", loaded: { action: "Tạo PDF", actionEn: "Create PDF", kind: "image", files: 1 } },
  { route: "crop", title: "Cắt lề PDF", titleEn: "Crop PDF", picker: "Chọn tệp", loaded: { action: "Cắt lề", actionEn: "Crop", kind: "pdf", files: 1, prepare: moveCropCorner } },
];

/** Uploads `files` files of `pages` pages whose names start with `stem`, and waits for the preview. */
export async function load(page: Page, route: Route, { stem = "tai-lieu", files = route.loaded!.files, pages = 2 } = {}) {
  if (route.loaded!.kind === "image") {
    await upload(page, pngFile(`${stem}.png`, makePng()));
    await expect(page.locator("img").first()).toBeVisible();
  } else {
    const buffer = await makePdf(pages);
    await upload(page, Array.from({ length: files }, (_, index) => pdfFile(`${stem}${index}.pdf`, buffer)));
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  }
  await expect(actionButton(page, route)).toBeEnabled();
}

/** The main action of a loaded tool, in either language. */
export function actionButton(page: Page, { loaded }: Route) {
  const { action, actionEn } = loaded!;
  return page.getByRole("button", { name: new RegExp(`^(${action}|${actionEn})$`) });
}

/** Runs the loaded tool and waits for its result. */
export async function run(page: Page, route: Route) {
  if (route.loaded!.hasNoResult) return;
  await route.loaded!.prepare?.(page);
  await actionButton(page, route).click();
  await expect(downloadControl(page, route)).toBeVisible({ timeout: 20_000 });
}

/** The main control of a result, in either language. */
export function downloadControl(page: Page, route: Route) {
  const { loaded } = route;
  if (loaded!.hasNoResult) return actionButton(page, route);
  return loaded!.hasSeveralResults
    ? page.getByRole("button", { name: /^(Tải tất cả|Download all) \(ZIP\)$/ })
    : page.getByRole("link", { name: /^(Tải xuống|Download)$/ });
}

export interface Look {
  theme: "light" | "dark";
  locale: "vi" | "en";
}

/** Opens the page in a theme and a language. Call before the first navigation. */
export async function setLook(page: Page, look: Look) {
  await page.addInitScript(({ theme, locale }) => {
    localStorage.setItem("pdf-tools.theme", theme);
    localStorage.setItem("pdf-tools.locale", locale);
  }, look);
}

export const titleIn = (route: Route, { locale }: Look) => (locale === "vi" ? route.title : route.titleEn);
