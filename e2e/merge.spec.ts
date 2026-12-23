import { PDFDocument } from "@cantoo/pdf-lib";
import type { Page } from "@playwright/test";

import { makePdf } from "./fixtures";
import { expectPdfDownload, openTool, pdfFile, removeFile, upload } from "./support/app";
import { expect, test } from "./support/test";
import { center, touchDrag } from "./support/touch";

test("gộp PDF theo đúng thứ tự đã chọn", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [
    pdfFile("trung-ten.pdf", await makePdf(1)),
    pdfFile("trung-ten.pdf", await makePdf(2)),
  ]);
  await expect(page.getByText(/^2 tệp, 3 trang/)).toBeVisible();
  await expect(page.locator("canvas").first()).toBeVisible({
    timeout: 20_000,
  });

  await page.getByRole("button", { name: "Gộp PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  const output = await PDFDocument.load(bytes);
  expect(output.getPages().map((pdfPage) => pdfPage.getSize())).toEqual([
    { width: 420, height: 595 },
    { width: 420, height: 595 },
    { width: 430, height: 605 },
  ]);
  // A result stays until something changes; then the action is offered again.
  await page.getByRole("button", { name: "Đưa trung-ten.pdf lên" }).last().click();
  await expect(page.getByRole("button", { name: "Gộp PDF", exact: true })).toBeVisible();
});

test("alternates the pages of two scans, the second one read from its end", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [pdfFile("truoc.pdf", await makePdf(3)), pdfFile("sau.pdf", await makePdf(2))]);
  await expect(page.getByText(/^2 tệp, 5 trang/)).toBeVisible();
  await page.locator("label").filter({ hasText: "Xen kẽ trang" }).click();
  await page.locator("label").filter({ hasText: "sau.pdf" }).click();
  await page.getByRole("button", { name: "Gộp PDF", exact: true }).click();
  const { pages } = await expectPdfDownload(page);
  expect(pages).toEqual([1, 2, 2, 1, 3].map((number) => `Trang thu ${number}`));
});

test("tên, metadata và bytes tài liệu không rời trình duyệt khi offline", async ({
  context,
  page,
}) => {
  test.skip(
    test.info().project.name !== "chromium",
    "Một phép chứng minh offline trên Chromium là đủ; các engine khác vẫn chạy toàn bộ happy path.",
  );
  await openTool(page, "merge", "Gộp PDF");
  await page.waitForLoadState("networkidle");
  const requestsAfterOffline: string[] = [];
  page.on("request", (request) => {
    requestsAfterOffline.push(
      `${request.method()} ${request.url()} ${request.postData() ?? ""}`,
    );
  });
  await context.setOffline(true);
  await upload(page, [
    pdfFile("noi-bo-a.pdf", await makePdf(1)),
    pdfFile("noi-bo-b.pdf", await makePdf(1)),
  ]);
  await expect(page.getByText(/^2 tệp, 2 trang/)).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("canvas").first()).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Gộp PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
  expect(requestsAfterOffline).toEqual([]);
});

test("thêm PDF nhiều lượt vẫn giữ file tốt và xem trước sau khi xóa file", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [
    pdfFile("a.pdf", await makePdf(1)),
    pdfFile("broken.pdf", Buffer.from("not a PDF")),
    pdfFile("b.pdf", await makePdf(2)),
  ]);
  await expect(page.getByText(/^2 tệp, 3 trang/)).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("broken.pdf");
  await page.getByRole("list", { name: "Danh sách tệp" }).getByRole("listitem").last().scrollIntoViewIfNeeded();
  await expect(page.locator("canvas")).toHaveCount(2);
  await removeFile(page, "a.pdf");
  await upload(page, pdfFile("c.pdf", await makePdf(1)));
  await expect(page.getByText(/^2 tệp, 3 trang/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("list", { name: "Danh sách tệp" }).getByRole("listitem").last().scrollIntoViewIfNeeded();
  await expect(page.locator("canvas")).toHaveCount(2);
  await page.getByRole("button", { name: "Gộp PDF", exact: true }).click();
  const { bytes } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(3);
});

test("hủy đọc PDF rồi thêm lại và làm lại công cụ", async ({ page }) => {
  await page.addInitScript(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      return this.name === "waiting.pdf" ? new Promise<ArrayBuffer>(() => {}) : read.call(this);
    };
  });
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, pdfFile("waiting.pdf", await makePdf(1)));
  await page.getByRole("button", { name: "Hủy mở tệp" }).click();
  await expect(page.getByRole("button", { name: "Chọn các tệp", exact: true })).toBeEnabled();
  const files = [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))];
  await upload(page, files);
  await expect(page.getByText(/^2 tệp, 2 trang/)).toBeVisible();
  await page.getByRole("button", { name: "Gộp PDF", exact: true }).click();
  await page.getByRole("button", { name: "Làm tệp khác" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Bắt đầu lại", exact: true }).click();
  await upload(page, files);
  await expect(page.getByText(/^2 tệp, 2 trang/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

/** File names in list order. */
const order = (page: Page) =>
  page.getByRole("list", { name: "Danh sách tệp" }).locator("[title]").evaluateAll((names) =>
    names.map((name) => name.getAttribute("title")),
  );

test("files can be reordered with the keyboard", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1)), pdfFile("c.pdf", await makePdf(1))]);
  await expect(page.getByText(/^3 tệp/)).toBeVisible();
  const announcement = page.locator('[id^="DndLiveRegion"]');
  await page.getByRole("button", { name: "Kéo để đổi vị trí a.pdf" }).focus();
  await page.keyboard.press("Space");
  await expect(announcement).toContainText("a.pdf");
  // dnd-kit ignores arrows until it has measured the rows, so press again until the row moves.
  await expect(async () => {
    if (!(await announcement.textContent())?.includes("vị trí 2")) await page.keyboard.press("ArrowDown");
    await expect(announcement).toContainText("vị trí 2", { timeout: 500 });
  }).toPass({ timeout: 5_000 });
  await page.keyboard.press("Space");
  await expect.poll(() => order(page)).toEqual(["b.pdf", "a.pdf", "c.pdf"]);
});

test("the file handle can be dragged with a finger", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "needs touch gestures from Chromium");
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
  const handle = page.getByRole("button", { name: "Kéo để đổi vị trí a.pdf" });
  const from = (await handle.boundingBox())!;
  const to = (await page.getByRole("button", { name: "Kéo để đổi vị trí b.pdf" }).boundingBox())!;
  await touchDrag(page, center(from), { ...center(to), y: center(to).y + 10 });
  await expect.poll(() => order(page)).toEqual(["b.pdf", "a.pdf"]);
});

test("the result goes to another tool without a download", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(2))]);
  await page.getByRole("button", { name: "Gộp PDF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Đã gộp 2 tệp" })).toBeFocused();
  await page.getByRole("button", { name: "Làm tiếp với tệp này" }).click();
  await page.getByRole("menuitem", { name: "Tách PDF" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tách PDF" })).toBeVisible();
});

test("leaving asks first while a result was not downloaded", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
  await page.getByRole("button", { name: "Gộp PDF", exact: true }).click();
  await expect(page.getByRole("link", { name: "Tải xuống" })).toBeVisible();
  await page.getByRole("link", { name: "Về danh sách công cụ" }).click();
  const question = page.getByRole("alertdialog", { name: "Rời công cụ này?" });
  await question.getByRole("button", { name: "Ở lại" }).click();
  await expect(page).toHaveURL(/#\/merge$/);
  await expectPdfDownload(page);
  await page.getByRole("link", { name: "Về danh sách công cụ" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Công cụ PDF" })).toBeVisible();
});

test("the language switch keeps the open files", async ({ page }) => {
  await openTool(page, "merge", "Gộp PDF");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
  await expect(page.getByText(/^2 tệp, 2 trang/)).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByText(/^2 files, 2 pages/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Merge PDF", exact: true })).toBeVisible();
});
