import { expect, test } from "./support/test";

// Empty in ordinary builds. A build for a server has these tools and is tested in e2e/server.
test.skip(Boolean(process.env.VITE_API_ORIGIN), "this build has a server");

test("a build without a server leaves out the tools that need one", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("link", { name: /Gộp PDF/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Word sang PDF|Sửa tệp lỗi/ })).toHaveCount(0);
  // Nothing is hidden from the user's point of view, so nothing has to be explained.
  await expect(page.getByText(/đang được ẩn/)).toHaveCount(0);
});

test("an old link to such a tool explains itself", async ({ page }) => {
  await page.goto("./#/word-to-pdf");
  await expect(page.getByRole("heading", { level: 1, name: "Word sang PDF" })).toBeVisible();
  await expect(page.getByText(/trang web này không có máy chủ/)).toBeVisible();
  await page.getByRole("link", { name: "Xem tất cả công cụ" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Công cụ PDF" })).toBeVisible();
});
