import type { Page } from "@playwright/test";

import { fitsViewport, openTool } from "./support/app";
import { load, routes } from "./support/states";
import { expect, test } from "./support/test";

const WIDTHS = [320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440, 1920];
const LONG_NAME = "a".repeat(120);

// Known defect (docs/research/qa-baseline.md, defect 1). Delete an entry when its fix lands:
// the test.fail below then reports "expected to fail, but passed".
const OVERFLOWS: Record<string, number[]> = {
  "page-numbers": [320, 360, 375, 390, 412, 430, 768],
  crop: [320, 360, 375, 390, 412, 430, 768],
};

async function resize(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function expectLayout(page: Page, width: number, button: string | null) {
  expect(await fitsViewport(page), `horizontal scroll at ${width}px`).toBe(true);
  if (!button) return;
  const box = await page.getByRole("button", { name: button, exact: true }).boundingBox();
  expect(box, `"${button}" is not visible at ${width}px`).not.toBeNull();
  expect(box!.x, `"${button}" is cut off at ${width}px`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `"${button}" is cut off at ${width}px`).toBeLessThanOrEqual(width);
}

for (const route of routes) {
  const name = route.route || "home";

  test(`${name}, empty, fits every width`, async ({ page }) => {
    await openTool(page, route.route, route.title);
    for (const width of WIDTHS) {
      await resize(page, width);
      await expectLayout(page, width, route.picker);
    }
  });

  if (!route.loaded) continue;
  const open = async (page: Page) => {
    await openTool(page, route.route, route.title);
    await load(page, route, { stem: LONG_NAME });
    await expect(page.getByText(LONG_NAME).first()).toBeVisible();
  };
  const known = OVERFLOWS[route.route] ?? [];
  const sound = WIDTHS.filter((width) => !known.includes(width));

  test(`${name}, loaded with a long file name, fits ${sound.join(", ")}`, async ({ page }) => {
    await open(page);
    for (const width of sound) {
      await resize(page, width);
      await expectLayout(page, width, route.loaded!.action);
    }
  });

  for (const width of known) {
    test(`${name}, loaded with a long file name, fits ${width}`, async ({ page }) => {
      await open(page);
      await resize(page, width);
      // Declared after the setup so that only the layout assertion may fail.
      test.fail(true, "long file names widen the page (grid child without min-w-0)");
      await expectLayout(page, width, route.loaded!.action);
    });
  }
}
