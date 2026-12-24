// Every route in its empty and loaded states, for layout and accessibility specs.
import type { Page } from "@playwright/test";

import {
  attachmentPdf, encryptedPdfs, formPdf, makePdf, makePng, metadataPdf, navigationPdf, textInputs, textPdf,
} from "../fixtures";
import { holdPrinting, pdfFile, pngFile, upload, type UploadFile } from "./app";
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
    /** Other files than PDF or images. */
    file?: () => UploadFile | Promise<UploadFile>;
    /** Steps before the tool takes a file. */
    before?: (page: Page) => Promise<void>;
    /** Steps between opening the file and the main action. */
    prepare?: (page: Page) => Promise<void>;
    /** Button of the question that the action asks first. */
    confirm?: RegExp;
    /** Opens the result. */
    password?: string;
    /** What the result offers; a PDF to download unless given. */
    result?: "file" | "zip" | "none";
    /** Heading of a result that has nothing to download. */
    done?: RegExp;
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
  { route: "split", title: "Tách PDF", titleEn: "Split PDF", picker: "Chọn các tệp", loaded: { action: "Tách PDF", actionEn: "Split PDF", kind: "pdf", files: 1, result: "zip" } },
  { route: "extract-pages", title: "Trích trang", titleEn: "Extract pages", picker: "Chọn tệp", loaded: { action: "Lưu (\\d+ )?trang", actionEn: "Save (\\d+ )?pages?", kind: "pdf", files: 1, prepare: selectFirstPage } },
  { route: "remove-pages", title: "Xóa trang", titleEn: "Remove pages", picker: "Chọn tệp", loaded: { action: "Xóa (\\d+ )?trang", actionEn: "Delete (\\d+ )?pages?", kind: "pdf", files: 1, prepare: selectFirstPage } },
  { route: "rotate", title: "Xoay trang", titleEn: "Rotate pages", picker: "Chọn tệp", loaded: { action: "Lưu PDF", actionEn: "Save PDF", kind: "pdf", files: 1, prepare: rotateAll } },
  { route: "organize", title: "Sắp xếp trang", titleEn: "Organize pages", picker: "Chọn tệp", loaded: { action: "Lưu PDF", actionEn: "Save PDF", kind: "pdf", files: 1 } },
  { route: "page-numbers", title: "Số trang và đầu, chân trang", titleEn: "Page numbers, header and footer", picker: "Chọn các tệp", loaded: { action: "Thêm số trang", actionEn: "Add page numbers", kind: "pdf", files: 1 } },
  { route: "page-numbers?mode=header-footer", title: "Số trang và đầu, chân trang", titleEn: "Page numbers, header and footer", picker: "Chọn các tệp", loaded: { action: "Thêm đầu và chân trang", actionEn: "Add header and footer", kind: "pdf", files: 1 } },
  { route: "watermark", title: "Hình mờ và nền", titleEn: "Watermark and background", picker: "Chọn các tệp", loaded: { action: "Thêm hình mờ", actionEn: "Add watermark", kind: "pdf", files: 1 } },
  { route: "watermark?mode=background", title: "Hình mờ và nền", titleEn: "Watermark and background", picker: "Chọn các tệp", loaded: { action: "Thêm nền", actionEn: "Add background", kind: "pdf", files: 1 } },
  { route: "page-size", title: "Khổ giấy và lề", titleEn: "Page size and margins", picker: "Chọn các tệp", loaded: { action: "Đổi khổ giấy", actionEn: "Change paper size", kind: "pdf", files: 1 } },
  { route: "page-size?mode=margins", title: "Khổ giấy và lề", titleEn: "Page size and margins", picker: "Chọn các tệp", loaded: { action: "Thêm lề", actionEn: "Add margins", kind: "pdf", files: 1 } },
  { route: "page-layout", title: "Bố cục in", titleEn: "Print layout", picker: "Chọn các tệp", loaded: { action: "Xếp trang", actionEn: "Arrange pages", kind: "pdf", files: 1 } },
  { route: "page-layout?mode=booklet", title: "Bố cục in", titleEn: "Print layout", picker: "Chọn các tệp", loaded: { action: "Tạo sổ gấp", actionEn: "Create booklet", kind: "pdf", files: 1 } },
  { route: "page-layout?mode=halves", title: "Bố cục in", titleEn: "Print layout", picker: "Chọn các tệp", loaded: { action: "Cắt đôi trang", actionEn: "Split pages", kind: "pdf", files: 1 } },
  { route: "viewer", title: "Xem PDF", titleEn: "View PDF", picker: "Chọn tệp", loaded: { action: "In", actionEn: "Print", kind: "pdf", files: 1, hasNoResult: true } },
  { route: "images-to-pdf", title: "Ảnh sang PDF", titleEn: "Images to PDF", picker: "Chọn ảnh", loaded: { action: "Tạo PDF", actionEn: "Create PDF", kind: "image", files: 1 } },
  { route: "scan-to-pdf", title: "Quét sang PDF", titleEn: "Scan to PDF", picker: "Chọn ảnh", loaded: { action: "Tạo PDF", actionEn: "Create PDF", kind: "image", files: 1 } },
  { route: "crop", title: "Cắt lề PDF", titleEn: "Crop PDF", picker: "Chọn tệp", loaded: { action: "Cắt lề", actionEn: "Crop", kind: "pdf", files: 1, prepare: moveCropCorner } },
  { route: "compress", title: "Giảm dung lượng", titleEn: "Compress PDF", picker: "Chọn các tệp", loaded: { action: "Giảm dung lượng", actionEn: "Compress PDF", kind: "pdf", files: 1 } },
  { route: "page-colors", title: "Đổi màu trang", titleEn: "Page colors", picker: "Chọn các tệp", loaded: { action: "Đổi màu trang", actionEn: "Change page colors", kind: "pdf", files: 1 } },
  { route: "pdf-to-images", title: "PDF sang ảnh", titleEn: "PDF to images", picker: "Chọn các tệp", loaded: { action: "Lưu thành ảnh", actionEn: "Save as images", kind: "pdf", files: 1, result: "zip" } },
  { route: "pdf-to-powerpoint", title: "PDF sang PowerPoint", titleEn: "PDF to PowerPoint", picker: "Chọn các tệp", loaded: { action: "Chuyển sang PowerPoint", actionEn: "Convert to PowerPoint", kind: "pdf", files: 1, result: "file" } },
  { route: "pdf-to-text", title: "PDF sang văn bản", titleEn: "PDF to text", picker: "Chọn các tệp", loaded: { action: "Lấy chữ", actionEn: "Get text", kind: "pdf", files: 1, result: "file" } },
  { route: "text-to-pdf", title: "Văn bản sang PDF", titleEn: "Text to PDF", picker: "Chọn các tệp", loaded: { action: "Tạo PDF", actionEn: "Create PDF", kind: "pdf", files: 1, file: () => ({ name: "a.md", mimeType: "text/markdown", buffer: textInputs().markdown }) } },
  { route: "html-to-pdf", title: "HTML sang PDF", titleEn: "HTML to PDF", picker: "Chọn tệp", loaded: { action: "Mở hộp thoại in", actionEn: "Open the print dialog", kind: "pdf", files: 1, file: () => ({ name: "a.html", mimeType: "text/html", buffer: textInputs().html }), prepare: holdPrinting, result: "none", done: /^(Đã mở hộp thoại in|The print dialog was opened)$/ } },
  { route: "metadata", title: "Thông tin tài liệu", titleEn: "Document details", picker: "Chọn các tệp", loaded: { action: "Lưu thông tin", actionEn: "Save details", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await metadataPdf()).bytes), prepare: (page) => page.getByRole("textbox", { name: /^(Chủ đề|Subject)$/ }).fill("Quý 4") } },
  { route: "attachments", title: "Tệp đính kèm", titleEn: "Attachments", picker: "Chọn tệp", loaded: { action: "Đính kèm vào PDF", actionEn: "Attach to the PDF", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await attachmentPdf()).bytes), prepare: addAttachment } },
  { route: "bookmarks", title: "Mục lục PDF", titleEn: "Bookmarks", picker: "Chọn tệp", loaded: { action: "Lưu mục lục", actionEn: "Save bookmarks", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await navigationPdf()).bytes), prepare: renameBookmark } },
  { route: "compare", title: "So sánh PDF", titleEn: "Compare PDFs", picker: "Chọn các tệp", loaded: { action: "So sánh", actionEn: "Compare", kind: "pdf", files: 2, file: async () => pdfFile("a.pdf", (await textPdf({ seed: 1 })).bytes), prepare: addSecondVersion, result: "zip" } },
  { route: "page-numbers?several", title: "Số trang và đầu, chân trang", titleEn: "Page numbers, header and footer", picker: "Chọn các tệp", loaded: { action: "Thêm số trang", actionEn: "Add page numbers", kind: "pdf", files: 3, result: "zip" } },
  { route: "workflows", title: "Quy trình", titleEn: "Workflows", picker: "Thêm bước", loaded: { action: "Chạy quy trình", actionEn: "Run workflow", kind: "pdf", files: 2, before: addSteps, result: "zip" } },
  { route: "protect", title: "Đặt mật khẩu", titleEn: "Protect PDF", picker: "Chọn các tệp", loaded: { action: "Đặt mật khẩu", actionEn: "Protect PDF", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", await makePdf(2)), prepare: (page) => page.getByLabel(/^(Mật khẩu mở tệp|Password to open the file)$/).fill("mat-khau"), password: "mat-khau" } },
  { route: "unlock", title: "Gỡ mật khẩu", titleEn: "Unlock PDF", picker: "Chọn các tệp", loaded: { action: "Gỡ mật khẩu", actionEn: "Remove password", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await encryptedPdfs()).userPassword.bytes), prepare: (page) => page.getByLabel(/^(Mật khẩu của tệp|Password of the file)$/).fill("mat-khau") } },
  { route: "flatten", title: "Cố định nội dung", titleEn: "Flatten PDF", picker: "Chọn các tệp", loaded: { action: "Cố định nội dung", actionEn: "Flatten PDF", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await formPdf()).bytes) } },
  { route: "redact", title: "Che và xóa nội dung", titleEn: "Redact PDF", picker: "Chọn tệp", loaded: { action: "Xóa vĩnh viễn 1 vùng", actionEn: "Permanently remove 1 area", kind: "pdf", files: 1, prepare: (page) => drawOnPage(page), confirm: /^(Xóa vĩnh viễn|Permanently remove)$/ } },
  { route: "edit", title: "Sửa PDF", titleEn: "Edit PDF", picker: "Chọn tệp", loaded: { action: "Lưu PDF", actionEn: "Save PDF", kind: "pdf", files: 1, prepare: writeText } },
  { route: "annotate", title: "Ghi chú PDF", titleEn: "Annotate PDF", picker: "Chọn tệp", loaded: { action: "Lưu PDF", actionEn: "Save PDF", kind: "pdf", files: 1, prepare: writeNote } },
  { route: "sign", title: "Ký PDF", titleEn: "Sign PDF", picker: "Chọn tệp", loaded: { action: "Ký PDF", actionEn: "Sign PDF", kind: "pdf", files: 1, prepare: typeSignature } },
  { route: "fill-form", title: "Điền biểu mẫu", titleEn: "Fill form", picker: "Chọn tệp", loaded: { action: "Lưu biểu mẫu", actionEn: "Save form", kind: "pdf", files: 1, file: async () => pdfFile("a.pdf", (await formPdf()).bytes), prepare: async (page) => {
    await expect(page.locator("canvas").first()).toBeVisible();
    // A box on wide screens, and on narrow ones a button that also opens the large control.
    await page.locator("[data-field$=dongY]").click();
  } } },
  { route: "create-form", title: "Tạo biểu mẫu", titleEn: "Create form", picker: "Chọn tệp", loaded: { action: "Tạo biểu mẫu", actionEn: "Create form", kind: "pdf", files: 1, prepare: (page) => page.getByRole("radio", { name: /^(Ô chữ|Text box)$/ }).click() } },
];

async function addSteps(page: Page) {
  for (const name of [/^(Số trang và đầu, chân trang|Page numbers, header and footer)$/, /^(Giảm dung lượng|Compress PDF)$/]) {
    await addStep(page, name);
  }
}

/** Adds a step to the open workflow and closes the sheet with its options on narrow screens. */
export async function addStep(page: Page, name: string | RegExp) {
  await page.getByRole("button", { name: /^(Thêm bước|Add step)$/ }).click();
  const list = page.getByRole("dialog", { name: /^(Chọn bước tiếp theo|Choose the next step)$/ });
  await list.getByRole("button", { name, exact: true }).click();
  await expect(list).toBeHidden();
  const sheet = page.getByRole("dialog");
  if (page.viewportSize()!.width < 1024) {
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await expect(sheet).toBeHidden();
}

/** Places a typed signature in the middle of the page. */
async function typeSignature(page: Page) {
  await page.getByRole("radio", { name: /^(Chữ ký|Signature)$/ }).click();
  await page.getByRole("dialog").locator("label").filter({ hasText: /^(Gõ|Type)$/ }).click();
  await page.getByRole("textbox", { name: /^(Họ tên|Full name)$/ }).fill("Trần Thị Ánh");
  await page.getByRole("button", { name: /^(Đặt lên trang|Place on page)$/ }).click();
  await expect(page.locator("[data-object]")).toBeVisible();
}

/** Writes a text in the middle of the page. */
async function writeText(page: Page) {
  await page.getByRole("radio", { name: /^(Chữ|Text)$/ }).click();
  await page.getByRole("button", { name: /^(Thêm vào giữa trang|Add to the middle of the page)$/ }).click();
  await page.getByRole("textbox", { name: /^(Nội dung|Content)$/ }).fill("Đã duyệt");
}

/** Puts a note in the middle of the page. */
async function writeNote(page: Page) {
  await page.getByRole("radio", { name: /^(Ghi chú|Note)$/ }).click();
  await page.getByRole("button", { name: /^(Thêm vào giữa trang|Add to the middle of the page)$/ }).click();
  await page.getByRole("textbox", { name: /^(Nội dung ghi chú|Text of the note)$/ }).fill("Xem lại");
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

async function addAttachment(page: Page) {
  await expect(page.getByRole("link", { name: /ghi-chu\.txt/ })).toBeVisible();
  await upload(page, { name: "bang-tinh.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2\n") });
}

async function renameBookmark(page: Page) {
  await page.getByRole("button", { name: /^Mục 1\.1/ }).click();
  await page.getByRole("textbox", { name: /^(Tên|Name)$/ }).fill("Mục 1.1 Tổng quan");
}

async function addSecondVersion(page: Page) {
  await expect(page.locator("canvas")).toHaveCount(1, { timeout: 20_000 });
  await upload(page, pdfFile("ban-moi.pdf", (await textPdf({ seed: 2 })).bytes));
  await expect(page.locator("canvas")).toHaveCount(2, { timeout: 20_000 });
}

/** Uploads `files` files of `pages` pages whose names start with `stem`, and waits for the preview. */
export async function load(page: Page, route: Route, { stem = "tai-lieu", files = route.loaded!.files, pages = 2 } = {}) {
  const { file, before, prepare } = route.loaded!;
  await before?.(page);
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
  if (route.loaded!.hasNoResult) return;
  await actionButton(page, route).click();
  const { confirm } = route.loaded!;
  if (confirm) await page.getByRole("alertdialog").getByRole("button", { name: confirm }).click();
  await expect(resultControl(page, route)).toBeVisible({ timeout: 20_000 });
}

/** The main control of the result, in either language. */
export function resultControl(page: Page, route: Route) {
  const { result, done, hasNoResult } = route.loaded!;
  if (hasNoResult) return actionButton(page, route);
  if (result === "none") return page.getByRole("heading", { name: done });
  if (result === "zip") return page.getByRole("button", { name: /^(Tải tất cả \(ZIP\)|Download all \(ZIP\))$/ });
  return page.getByRole("link", { name: /^(Tải xuống|Download)$/ });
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
