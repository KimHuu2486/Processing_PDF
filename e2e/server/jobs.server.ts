// What can go wrong between the browser and the server.
import type { APIRequestContext } from "@playwright/test";

import { docx, makePdf, textPdf } from "../fixtures";
import { pdfFile } from "../support/app";
import { API_ORIGIN, BACKEND } from "./origin";
import { agree, button, downloadResult, expect, openWith, start, test } from "./support";

const small = async () => pdfFile("a.pdf", await makePdf(1));
const word = () => ({ name: "a.docx", mimeType: "", buffer: docx(["Xin chào"]) });
const failed = (page: import("@playwright/test").Page) => page.getByRole("alert");

/** Takes the server much longer than a page needs to get in line. */
const LONG = docx(Array<string>(30_000).fill("Bận"));

/** Jobs of somebody else, which keep the server busy. */
async function occupy(request: APIRequestContext, count: number) {
  const jobs: { path: string; headers: Record<string, string> }[] = [];
  for (let index = 0; index < count; index += 1) {
    const response = await request.post(`${BACKEND}/v1/jobs/word-to-pdf`, {
      headers: { "X-Forwarded-For": `172.16.0.${Math.floor(Math.random() * 250) + 1}` },
      multipart: { file: { name: "a.docx", mimeType: "application/octet-stream", buffer: LONG } },
    });
    expect(response.status()).toBe(202);
    const { jobId, token } = (await response.json()) as { jobId: string; token: string };
    jobs.push({ path: `${BACKEND}/v1/jobs/${jobId}`, headers: { Authorization: `Bearer ${token}` } });
  }
  return () => Promise.all(jobs.map(({ path, headers }) => request.delete(path, { headers })));
}

test("nothing is sent before the user agrees, and refusing sends nothing", async ({ page, traffic }) => {
  await openWith(page, "repair", "Sửa tệp lỗi", await small());
  await button(page, "Sửa tệp").click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("a.pdf");
  await expect(dialog).toContainText("chậm nhất sau 10 phút");
  await dialog.getByRole("button", { name: "Hủy" }).click();
  await expect(button(page, "Sửa tệp")).toBeVisible();
  expect(traffic.calls.filter((call) => call !== "GET /v1/capabilities")).toEqual([]);
});

test("opening the app only wakes the server, and browser tools send it nothing more", async ({ page, traffic }) => {
  await page.goto("./");
  await expect(page.getByRole("link", { name: /Sửa tệp lỗi/ })).toBeVisible();
  await page.goto("./#/split");
  await page.locator('input[type="file"]').first().setInputFiles(await small());
  await expect(button(page, "Tách PDF")).toBeVisible();
  expect(new Set(traffic.calls)).toEqual(new Set(["GET /v1/capabilities"]));
});

test("Local-only mode hides the tools and contacts nobody", async ({ page, traffic }) => {
  await page.addInitScript(() => localStorage.setItem("pdf-tools.local-only", "true"));
  await page.goto("./");
  await expect(page.getByText(/^10 công cụ cần tải tệp lên đang được ẩn/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Sửa tệp lỗi/ })).toHaveCount(0);
  await page.goto("./#/repair");
  await expect(page.getByText(/Công cụ này cần tải tệp lên/)).toBeVisible();
  // Not even the call that wakes the server.
  expect(traffic.calls).toEqual([]);
  const blocked = await page.evaluate((url) => fetch(url).then(() => false, () => true), `${API_ORIGIN}/v1/capabilities`);
  expect(blocked).toBe(true);
  // The browser may announce the blocked attempt above, but it never leaves.
  expect(traffic.calls.filter((call) => call !== "GET /v1/capabilities")).toEqual([]);
});

test("a server that does not answer is waited for, and the file stays here", async ({ page, server, traffic }) => {
  await page.clock.install();
  await server.set("down");
  await openWith(page, "repair", "Sửa tệp lỗi", await small());
  await start(page, "Sửa tệp");
  for (let step = 0; step < 30; step += 1) {
    if (await failed(page).isVisible()) break;
    await page.clock.runFor(5_000);
  }
  await expect(failed(page)).toContainText("Không kết nối được máy chủ. Tệp chưa được gửi đi.");
  expect(traffic.count(/^POST/)).toBe(0);
  await server.set("up");
  await button(page, "Thử lại").click();
  await agree(page);
  await page.clock.resume();
  await downloadResult(page);
});

test("a sleeping server is explained, and the upload starts once it is awake", async ({ page, server, traffic }) => {
  await server.set("asleep");
  await openWith(page, "repair", "Sửa tệp lỗi", await small());
  await start(page, "Sửa tệp");
  await expect(page.getByText("Đang khởi động máy chủ")).toBeVisible();
  await expect(page.getByText("Thường mất khoảng 1 phút. Tệp chưa được gửi đi.")).toBeVisible();
  expect(traffic.count(/^POST/)).toBe(0);
  await server.set("up");
  await downloadResult(page);
  expect(traffic.count("POST /v1/jobs/repair")).toBe(1);
});

test("a full queue is reported, and trying again works later", async ({ page, request }) => {
  const free = await occupy(request, 3);
  await openWith(page, "repair", "Sửa tệp lỗi", await small());
  await start(page, "Sửa tệp");
  await expect(failed(page)).toContainText("Máy chủ đang bận với các tệp khác.");
  await free();
  await start(page, "Thử lại");
  await downloadResult(page);
});

test("a waiting job says how many are ahead", async ({ page, request }) => {
  const free = await occupy(request, 2);
  await openWith(page, "repair", "Sửa tệp lỗi", await small());
  await start(page, "Sửa tệp");
  await expect(page.getByText(/Đang chờ đến lượt, còn \d việc phía trước/).first()).toBeVisible();
  await free();
  await downloadResult(page);
});

test("the sixth job within ten minutes is told when to come back", async ({ page, request, server }) => {
  for (let index = 0; index < 5; index += 1) {
    const response = await request.post(`${BACKEND}/v1/jobs/repair`, {
      headers: { "X-Forwarded-For": server.clientAddress },
      multipart: { file: { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("no PDF") } },
    });
    expect(response.status()).not.toBe(429);
  }
  await openWith(page, "repair", "Sửa tệp lỗi", await small());
  await start(page, "Sửa tệp");
  await expect(failed(page)).toContainText(/Bạn đã gửi nhiều tệp trong thời gian ngắn\. Thử lại sau \d+ phút\./);
});

test("cancelling during the upload stops it", async ({ page, context, browserName, request }) => {
  test.skip(browserName !== "chromium", "only Chromium can slow down an upload");
  const session = await context.newCDPSession(page);
  await openWith(page, "repair", "Sửa tệp lỗi", pdfFile("lon.pdf", Buffer.concat([await makePdf(1), Buffer.alloc(3_000_000, 32)])));
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: 200_000 });
  const aborted = page.waitForEvent("requestfailed", (failure) => failure.url().endsWith("/v1/jobs/repair"));
  await start(page, "Sửa tệp");
  await expect(page.getByText("Đang gửi tệp tới máy chủ").first()).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", /^[1-9]/);
  await button(page, "Hủy").click();
  await aborted;
  await expect(button(page, "Sửa tệp")).toBeVisible();
  // The server is free again: the queue takes three jobs of somebody else.
  await (await occupy(request, 3))();
});

test("cancelling during the work deletes the job on the server", async ({ page, request }) => {
  const free = await occupy(request, 1);
  await openWith(page, "word-to-pdf", "Word sang PDF", word());
  const accepted = page.waitForResponse((response) => response.status() === 202);
  await start(page, "Chuyển sang PDF");
  const { jobId, token } = (await (await accepted).json()) as { jobId: string; token: string };
  const deleted = page.waitForRequest((sent) => sent.method() === "DELETE");
  await button(page, "Hủy").click();
  await deleted;
  await expect
    .poll(async () => (await request.get(`${BACKEND}/v1/jobs/${jobId}`, { headers: { Authorization: `Bearer ${token}` } })).status())
    .toBe(404);
  await free();
});

test("leaving during a running job asks first", async ({ page, request }) => {
  const free = await occupy(request, 1);
  await openWith(page, "word-to-pdf", "Word sang PDF", word());
  await start(page, "Chuyển sang PDF");
  await expect(page.getByText(/Đang chờ đến lượt/).first()).toBeVisible();
  await page.getByRole("link", { name: "Về danh sách công cụ" }).click();
  await page.getByRole("alertdialog", { name: "Rời công cụ này?" }).getByRole("button", { name: "Ở lại" }).click();
  await free();
  await downloadResult(page);
});

test("Local-only mode of one tab ends the upload of another", async ({ page, context, request }) => {
  const free = await occupy(request, 1);
  await openWith(page, "word-to-pdf", "Word sang PDF", word());
  await start(page, "Chuyển sang PDF");
  await expect(page.getByText(/Đang chờ đến lượt/).first()).toBeVisible();
  const deleted = page.waitForRequest((sent) => sent.method() === "DELETE");
  const other = await context.newPage();
  await other.goto("./#/privacy");
  await other.getByText("Chỉ xử lý trên máy này", { exact: true }).click();
  await deleted;
  await expect(page.getByText(/Công cụ này cần tải tệp lên/)).toBeVisible();
  await free();
});

test("a short loss of the network does not end the job", async ({ page, context }) => {
  await openWith(page, "word-to-pdf", "Word sang PDF", word());
  const accepted = page.waitForResponse((response) => response.status() === 202);
  await start(page, "Chuyển sang PDF");
  await accepted;
  await context.setOffline(true);
  await expect(page.getByText("Mất kết nối, đang thử lại").first()).toBeVisible();
  await context.setOffline(false);
  await downloadResult(page);
});

test("without a network the tool says so and asks for nothing", async ({ page, context }) => {
  await openWith(page, "repair", "Sửa tệp lỗi", await small());
  await context.setOffline(true);
  await button(page, "Sửa tệp").click();
  await expect(failed(page)).toContainText("Bạn đang ngoại tuyến.");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("a result that breaks off needs a new job, and says why", async ({ page, server, traffic }) => {
  const { bytes } = await textPdf({ pages: 2 });
  await openWith(page, "repair", "Sửa tệp lỗi", pdfFile("a.pdf", bytes));
  // The server sends its only copy, but it does not arrive.
  await server.set("cut");
  await start(page, "Sửa tệp");
  await expect(failed(page)).toContainText("Máy chủ chỉ gửi kết quả một lần rồi xóa", { timeout: 60_000 });
  await start(page, "Thử lại");
  await downloadResult(page);
  expect(traffic.count("POST /v1/jobs/repair")).toBe(2);
});
