import type { Locator, Page } from "@playwright/test";

import { fitsViewport, openTool } from "./support/app";
import { actionButton, downloadControl, load, routes, run, setLook, titleIn, type Look } from "./support/states";
import { expect, test } from "./support/test";

const WIDTHS = [320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440, 1920];
const LONG_NAME = "a".repeat(120);

async function resize(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function expectLayout(page: Page, width: number, control: Locator) {
  expect(await fitsViewport(page), `horizontal scroll at ${width}px`).toBe(true);
  const box = await control.boundingBox();
  expect(box, `${control} is not visible at ${width}px`).not.toBeNull();
  expect(box!.x, `${control} is cut off at ${width}px`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `${control} is cut off at ${width}px`).toBeLessThanOrEqual(width);
}

for (const route of routes) {
  const name = route.route || "home";

  test(`${name}, empty, fits every width`, async ({ page }) => {
    await openTool(page, route.route, route.title);
    for (const width of WIDTHS) {
      await resize(page, width);
      await expectLayout(page, width, page.getByRole("button", { name: route.picker, exact: true }));
    }
  });

  if (!route.loaded) continue;
  test(`${name}, loaded with a long file name, fits every width`, async ({ page }) => {
    await openTool(page, route.route, route.title);
    await load(page, route, { stem: LONG_NAME });
    await expect(page.getByText(LONG_NAME).first()).toBeVisible();
    for (const width of WIDTHS) {
      await resize(page, width);
      await expectLayout(page, width, actionButton(page, route));
    }
  });

  // English has other line lengths, and the result has the longest text of all.
  test(`${name}, with a result in English, fits every width`, async ({ page }) => {
    const look: Look = { theme: "dark", locale: "en" };
    await setLook(page, look);
    await openTool(page, route.route, titleIn(route, look));
    await load(page, route, { stem: LONG_NAME });
    for (const width of WIDTHS) {
      await resize(page, width);
      await expectLayout(page, width, actionButton(page, route));
    }
    await run(page, route);
    for (const width of WIDTHS) {
      await resize(page, width);
      await expectLayout(page, width, downloadControl(page, route));
    }
  });
}

test("the privacy page fits every width", async ({ page }) => {
  await openTool(page, "privacy", "Quyền riêng tư");
  for (const width of WIDTHS) {
    await resize(page, width);
    expect(await fitsViewport(page), `horizontal scroll at ${width}px`).toBe(true);
    const box = (await page.locator("label").filter({ has: page.getByRole("switch") }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `the switch is cut off at ${width}px`).toBeLessThanOrEqual(width);
  }
});
