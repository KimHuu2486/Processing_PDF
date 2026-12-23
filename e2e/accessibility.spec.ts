import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { makePdf } from "./fixtures";
import { openTool, pdfFile, upload } from "./support/app";
import { load, routes } from "./support/states";
import { expect, test } from "./support/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// Known text-contrast failures in loaded states (slate-500 on slate-100, 4.34:1).
// Delete an entry when its fix lands.
const LOW_CONTRAST = new Set(["merge", "organize", "page-numbers", "crop"]);

const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations;

for (const route of routes) {
  const name = route.route || "home";

  test(`${name} has no axe violations when empty`, async ({ page }) => {
    await openTool(page, route.route, route.title);
    expect(await violations(page)).toEqual([]);
  });

  if (!route.loaded) continue;

  test(`${name} has no axe violations with files loaded`, async ({ page }) => {
    await openTool(page, route.route, route.title);
    // Many files or pages keep some lazy previews pending at every viewport,
    // so the placeholder text is always part of what axe sees.
    if (route.route === "merge") await load(page, route, { files: 12 });
    else if (route.route === "organize") await load(page, route, { pages: 24 });
    else await load(page, route);
    if (route.route === "merge" || route.route === "organize") {
      await expect(page.getByText(/Đang chờ xem trước|Xem trước sẽ tải/).last()).toBeAttached();
    }
    const found = await violations(page);
    if (!LOW_CONTRAST.has(route.route)) {
      expect(found).toEqual([]);
      return;
    }
    expect(found.filter((violation) => violation.id !== "color-contrast")).toEqual([]);
    test.fail(true, "known contrast failure in this loaded state");
    expect(found).toEqual([]);
  });
}

test("organize pages can be reordered by keyboard drag", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); // several columns, so ArrowRight has a target
  await openTool(page, "organize", "Sắp xếp PDF");
  await upload(page, pdfFile("keo.pdf", await makePdf(3)));
  const list = page.getByRole("list", { name: "Các trang PDF có thể sắp xếp" });
  const handles = list.getByRole("button", { name: /^Kéo để sắp xếp/ });
  await expect(handles).toHaveCount(3);
  const order = () => handles.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));
  const [first, second, third] = await order();
  const announcement = page.locator('[id^="DndLiveRegion"]');

  await handles.first().focus();
  await page.keyboard.press("Space");
  await expect(announcement).toContainText(first!.replace("Kéo để sắp xếp ", ""));
  // Audit B2: React Aria swallows the keys after pick-up, so the drag gets stuck.
  test.fail(true, "keyboard drag is broken (docs/research/frontend-audit.md, B2)");
  // dnd-kit ignores arrows until it has measured the targets, so resend while the item has not moved.
  const target = second!.replace("Kéo để sắp xếp ", "");
  await expect(async () => {
    if (!(await announcement.textContent())?.includes(target)) await page.keyboard.press("ArrowRight");
    await expect(announcement).toContainText(target, { timeout: 500 });
  }).toPass({ timeout: 3_000 });
  await page.keyboard.press("Space");
  await expect.poll(order, { timeout: 3_000 }).toEqual([second, first, third]);
});
