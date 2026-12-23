import { holdPrinting, openTool, upload } from "./support/app";
import { expect, test } from "./support/test";
import { validatePdf } from "./support/validate-pdf";

// Everything here tries to run or to load something. The privacy check of `test` watches requests.
const HOSTILE = `<!doctype html><html><head><meta charset="utf-8"><title>Hóa đơn</title>
<link rel="stylesheet" href="https://example.invalid/a.css"><base href="https://example.invalid/">
<meta http-equiv="refresh" content="1;url=https://example.invalid/away">
<style>@import url(https://example.invalid/b.css); h1 { color: rgb(200, 0, 0); background: url(https://example.invalid/b.png) }
@font-face { font-family: x; src: url(https://example.invalid/x.woff2) } p { font-family: x, sans-serif }</style></head>
<body><h1>Hóa đơn số 12</h1><p>Tổng cộng: 1.200.000 đ</p>
<p><a href="https://example.invalid/link">Xem thêm</a></p>
<img src="https://example.invalid/i.png" srcset="https://example.invalid/i2.png 2x" onerror="parent.__pwned = 1">
<svg width="5" height="5" onload="parent.__pwned = 1"></svg>
<iframe src="https://example.invalid/frame"></iframe><form action="https://example.invalid/post"><button>Gửi</button></form>
<script>parent.__pwned = 1</script><script src="https://example.invalid/a.js"></script></body></html>`;

test("in tệp HTML mà không chạy mã và không tải gì từ mạng", async ({ page, context, browserName }) => {
  await openTool(page, "html-to-pdf", "HTML sang PDF");
  await expect(page.getByText(/Không mở được địa chỉ trang web/)).toBeVisible();
  await expect(page.getByText(/PDF được lưu qua hộp thoại in/)).toBeVisible();
  await upload(page, { name: "hoa-don.html", mimeType: "text/html", buffer: Buffer.from(HOSTILE) });
  const frame = page.frameLocator("iframe");
  await expect(frame.getByRole("heading", { name: "Hóa đơn số 12" })).toBeVisible();
  await expect(page.getByText(/nằm ngoài tệp không được đưa vào/)).toBeVisible();
  await expect(page.getByText(/Mã trong trang không chạy/)).toBeVisible();

  await frame.getByRole("link", { name: "Xem thêm" }).click();
  await frame.getByRole("button", { name: "Gửi" }).click();
  await page.waitForTimeout(1500); // longer than the refresh in the file
  await expect(frame.getByRole("heading", { name: "Hóa đơn số 12" })).toBeVisible();
  expect(await page.evaluate(() => "__pwned" in window)).toBe(false);

  await holdPrinting(page);
  await page.getByRole("button", { name: "Mở hộp thoại in" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Đã mở hộp thoại in" })).toBeVisible();
  await expect(page.locator("iframe")).toHaveAttribute("data-printed", "1");

  // The dialog itself cannot be tested. What the frame holds becomes a PDF the same way.
  if (browserName !== "chromium") return;
  const html = await page.locator("iframe").evaluate((element) =>
    (element as HTMLIFrameElement).contentDocument!.documentElement.outerHTML);
  const paper = await context.newPage();
  await paper.setContent(html);
  const { pages } = await validatePdf(await paper.pdf());
  expect(pages[0]).toContain("Hóa đơn số 12");
  expect(pages[0]).toContain("1.200.000 đ");
});

test("không mở tệp chỉ có nội dung tạo bằng mã", async ({ page }) => {
  await openTool(page, "html-to-pdf", "HTML sang PDF");
  await upload(page, { name: "app.html", mimeType: "text/html", buffer: Buffer.from('<div id="app"></div><script>1</script>') });
  await expect(page.getByRole("alert")).toContainText("không có nội dung để in");
});
