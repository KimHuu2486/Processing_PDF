// Every route in its empty and loaded states, for layout and accessibility specs.
import type { Page } from "@playwright/test";

import { makePdf, makePng } from "../fixtures";
import { pdfFile, pngFile, upload } from "./app";
import { expect } from "./test";

export interface Route {
  route: string;
  title: string;
  /** Primary button of the empty state (null: the home page has none). */
  picker: string | null;
  /** Present for tools: what a loaded state consists of. */
  loaded?: {
    action: string;
    kind: "pdf" | "image";
    files: number;
  };
}

export const routes: Route[] = [
  { route: "", title: "Mọi công cụ PDF bạn cần, chạy ngay trên thiết bị", picker: null },
  { route: "merge", title: "Gộp PDF", picker: "Chọn tệp", loaded: { action: "Gộp PDF", kind: "pdf", files: 2 } },
  { route: "split", title: "Tách PDF", picker: "Chọn tệp", loaded: { action: "Tách khoảng trang", kind: "pdf", files: 1 } },
  { route: "organize", title: "Sắp xếp PDF", picker: "Chọn tệp", loaded: { action: "Tạo PDF đã sắp xếp", kind: "pdf", files: 1 } },
  { route: "page-numbers", title: "Đánh số trang", picker: "Chọn tệp", loaded: { action: "Thêm số trang", kind: "pdf", files: 1 } },
  { route: "images-to-pdf", title: "Ảnh sang PDF", picker: "Chọn ảnh", loaded: { action: "Tạo PDF từ ảnh", kind: "image", files: 1 } },
  { route: "scan-to-pdf", title: "Quét ảnh thành PDF", picker: "Chọn ảnh", loaded: { action: "Tạo PDF bản quét", kind: "image", files: 1 } },
  { route: "crop", title: "Cắt lề PDF", picker: "Chọn tệp", loaded: { action: "Áp dụng CropBox", kind: "pdf", files: 1 } },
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
  await expect(page.getByRole("button", { name: route.loaded!.action, exact: true })).toBeEnabled();
}
