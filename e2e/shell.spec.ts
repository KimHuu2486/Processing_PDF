import AxeBuilder from "@axe-core/playwright";

import { fitsViewport } from "./support/app";
import { expect, test } from "./support/test";

test("trang chủ hiển thị đủ công cụ và không có lỗi accessibility tự động", async ({
  page,
}) => {
  await page.goto("./");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Mọi công cụ PDF bạn cần, chạy ngay trên thiết bị",
    }),
  ).toBeVisible();
  await expect(page.getByText("7 công cụ")).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});
