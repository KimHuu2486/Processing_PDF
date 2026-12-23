// Every route in its empty and loaded states, for layout and accessibility specs.
import type { Page } from "@playwright/test";

import { encryptedPdfs, formPdf, makePdf, makePng } from "../fixtures";
import { pdfFile, pngFile, upload, type UploadFile } from "./app";
import { expect } from "./test";

export interface Route {
  route: string;
  title: string;
  titleEn: string;
  /** Primary button of the empty state. */
  picker: string;
  /** Present for tools: what a loaded state consists of. */
  loaded?: {
    action: string;
    actionEn: string;
    kind: "pdf" | "image";
    files: number;
    /** Another file than plain pages. */
    file?: () => UploadFile | Promise<UploadFile>;
    /** Steps between opening the file and the main action. */
    prepare?: (page: Page) => Promise<void>;
    /** Button of the question that the action asks first. */
    confirm?: RegExp;
    /** Opens the result. */
    password?: string;
  };
}

export const routes: Route[] = [
  { route: "", title: "Công cụ PDF", titleEn: "PDF tools", picker: "Mở tệp" },
  { route: "merge", title: "Gộp PDF", titleEn: "Merge PDF", picker: "Chọn các tệp", loaded: { action: "Gộp PDF", actionEn: "Merge PDF", kind: "pdf", files: 2 } },
  { route: "split", title: "Tách PDF", titleEn: "Split PDF", picker: "Chọn tệp", loaded: { action: "Tách PDF", actionEn: "Split PDF", kind: "pdf", files: 1 } },
  { route: "organize", title: "Sắp xếp trang", titleEn: "Organize pages", picker: "Chọn tệp", loaded: { action: "Lưu PDF", actionEn: "Save PDF", kind: "pdf", files: 1 } },
  { route: "page-numbers", title: "Đánh số trang", titleEn: "Page numbers", picker: "Chọn tệp", loaded: { action: "Thêm số trang", actionEn: "Add page numbers", kind: "pdf", files: 1 } },
  { route: "images-to-pdf", title: "Ảnh sang PDF", titleEn: "Images to PDF", picker: "Chọn ảnh", loaded: { action: "Tạo PDF", actionEn: "Create PDF", kind: "image", files: 1 } },
  { route: "scan-to-pdf", title: "Quét sang PDF", titleEn: "Scan to PDF", picker: "Chọn ảnh", loaded: { action: "Tạo PDF", actionEn: "Create PDF", kind: "image", files: 1 } },
  { route: "crop", title: "Cắt lề PDF", titleEn: "Crop PDF", picker: "Chọn tệp", loaded: { action: "Cắt lề", actionEn: "Crop", kind: "pdf", files: 1 } },
  { route: "protect", title: "Đặt mật khẩu", titleEn: "Protect PDF", picker: "Chọn tệp", loaded: { action: "Đặt mật khẩu", actionEn: "Protect PDF", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", await makePdf(2)), prepare: (page) => page.getByLabel(/^(Mật khẩu mở tệp|Password to open the file)$/).fill("mat-khau"), password: "mat-khau" } },
  { route: "unlock", title: "Gỡ mật khẩu", titleEn: "Unlock PDF", picker: "Chọn tệp", loaded: { action: "Gỡ mật khẩu", actionEn: "Remove password", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await encryptedPdfs()).userPassword.bytes), prepare: (page) => page.getByLabel(/^(Mật khẩu của tệp|Password of the file)$/).fill("mat-khau") } },
  { route: "flatten", title: "Cố định nội dung", titleEn: "Flatten PDF", picker: "Chọn tệp", loaded: { action: "Cố định nội dung", actionEn: "Flatten PDF", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await formPdf()).bytes) } },
  { route: "redact", title: "Che và xóa nội dung", titleEn: "Redact PDF", picker: "Chọn tệp", loaded: { action: "Xóa vĩnh viễn 1 vùng", actionEn: "Permanently remove 1 area", kind: "pdf", files: 1, prepare: (page) => drawOnPage(page), confirm: /^(Xóa vĩnh viễn|Permanently remove)$/ } },
  { route: "sign", title: "Ký PDF", titleEn: "Sign PDF", picker: "Chọn tệp", loaded: { action: "Ký PDF", actionEn: "Sign PDF", kind: "pdf", files: 1, prepare: typeSignature } },
  { route: "fill-form", title: "Điền biểu mẫu", titleEn: "Fill form", picker: "Chọn tệp", loaded: { action: "Lưu biểu mẫu", actionEn: "Save form", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await formPdf()).bytes), prepare: async (page) => {
    await expect(page.locator("canvas").first()).toBeVisible();
    // A box on wide screens, and on narrow ones a button that also opens the large control.
    await page.locator("[data-field$=dongY]").click();
  } } },
  { route: "create-form", title: "Tạo biểu mẫu", titleEn: "Create form", picker: "Chọn tệp", loaded: { action: "Tạo biểu mẫu", actionEn: "Create form", kind: "pdf", files: 1, prepare: (page) => page.getByRole("radio", { name: /^(Ô chữ|Text box)$/ }).click() } },
];

/** Places a typed signature in the middle of the page. */
async function typeSignature(page: Page) {
  await page.getByRole("radio", { name: /^(Chữ ký|Signature)$/ }).click();
  await page.getByRole("dialog").locator("label").filter({ hasText: /^(Gõ|Type)$/ }).click();
  await page.getByRole("textbox", { name: /^(Họ tên|Full name)$/ }).fill("Trần Thị Ánh");
  await page.getByRole("button", { name: /^(Đặt lên trang|Place on page)$/ }).click();
  await expect(page.locator("[data-object]")).toBeVisible();
}

/** Draws a box in the middle of the page on screen, in shares of its size. */
export async function drawOnPage(page: Page, [left, top, right, bottom] = [0.2, 0.05, 0.7, 0.15]) {
  const layer = page.locator("[data-page-objects]");
  // A page can be taller than its canvas. Firefox would centre it, with its top out of sight.
  await layer.evaluate((element) => element.scrollIntoView({ block: "start" }));
  const box = (await layer.boundingBox())!;
  await page.mouse.move(box.x + box.width * left, box.y + box.height * top);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * right, box.y + box.height * bottom, { steps: 4 });
  await page.mouse.up();
}

/** Uploads `files` files of `pages` pages whose names start with `stem`, and waits for the preview. */
export async function load(page: Page, route: Route, { stem = "tai-lieu", files = route.loaded!.files, pages = 2 } = {}) {
  const { file, prepare } = route.loaded!;
  if (file) {
    const { name, ...content } = await file();
    await upload(page, { ...content, name: `${stem}${name.slice(name.lastIndexOf("."))}` });
  } else if (route.loaded!.kind === "image") {
    await upload(page, pngFile(`${stem}.png`, makePng()));
    await expect(page.locator("img").first()).toBeVisible();
  } else {
    const buffer = await makePdf(pages);
    await upload(page, Array.from({ length: files }, (_, index) => pdfFile(`${stem}${index}.pdf`, buffer)));
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
  }
  await prepare?.(page);
  await expect(actionButton(page, route)).toBeEnabled();
}

/** The main action of a loaded tool, in either language. */
export function actionButton(page: Page, { loaded }: Route) {
  const { action, actionEn } = loaded!;
  return page.getByRole("button", { name: new RegExp(`^(${action}|${actionEn})$`) });
}

/** Runs the loaded tool and waits for its result. */
export async function run(page: Page, route: Route) {
  if (route.route === "crop") {
    await page.getByRole("button", { name: /^(Góc trên bên trái|Top left corner)$/ }).focus();
    await page.keyboard.press("Shift+ArrowDown");
  }
  await actionButton(page, route).click();
  const { confirm } = route.loaded!;
  if (confirm) await page.getByRole("alertdialog").getByRole("button", { name: confirm }).click();
  await expect(page.getByRole("link", { name: /^(Tải xuống|Download)$/ })).toBeVisible({ timeout: 20_000 });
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
