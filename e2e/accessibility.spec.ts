import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { openTool } from "./support/app";
import { load, routes, run, setLook, titleIn, type Look } from "./support/states";
import { expect, test } from "./support/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** A sandboxed frame shows the user's own file and runs no scripts, axe included, so it is left out. */
const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(TAGS).exclude("iframe[sandbox]").analyze()).violations;

const LOOKS: Look[] = [
  { theme: "light", locale: "vi" },
  { theme: "dark", locale: "en" },
  { theme: "dark", locale: "vi" },
  { theme: "light", locale: "en" },
];

for (const look of LOOKS) {
  const suffix = `${look.theme}, ${look.locale}`;
  // Two looks cover both themes and both languages; Chromium checks the other combinations.
  const isExtra = LOOKS.indexOf(look) > 1;

  for (const route of routes) {
    const name = route.route || "home";

    test(`${name} has no axe violations when empty (${suffix})`, async ({ page, browserName }) => {
      test.skip(isExtra && browserName !== "chromium", "covered by Chromium");
      await setLook(page, look);
      await openTool(page, route.route, titleIn(route, look));
      expect(await violations(page)).toEqual([]);
    });

    if (!route.loaded) continue;

    test(`${name} has no axe violations with files and a result (${suffix})`, async ({ page, browserName }) => {
      test.skip(isExtra && browserName !== "chromium", "covered by Chromium");
      await setLook(page, look);
      await openTool(page, route.route, titleIn(route, look));
      if (route.route === "merge") await load(page, route, { files: 12 });
      else if (route.route === "organize") await load(page, route, { pages: 24 });
      else await load(page, route);
      expect(await violations(page)).toEqual([]);
      await run(page, route);
      // The page scrolls to the result. Without room for everything, a row half under the sticky
      // header would count as a small target.
      const { width } = page.viewportSize()!;
      await page.setViewportSize({ width, height: 2400 });
      expect(await violations(page)).toEqual([]);
    });
  }

  test(`the privacy page has no axe violations (${suffix})`, async ({ page, browserName }) => {
    test.skip(isExtra && browserName !== "chromium", "covered by Chromium");
    await setLook(page, look);
    await openTool(page, "privacy", look.locale === "vi" ? "Quyền riêng tư" : "Privacy");
    expect(await violations(page)).toEqual([]);
  });
}

test("the selection of a page grid has no axe violations", async ({ page }) => {
  const route = routes.find(({ route }) => route === "organize")!;
  await openTool(page, route.route, route.title);
  await load(page, route, { pages: 6 });
  await page.getByRole("option").nth(1).click();
  await page.getByRole("option").nth(2).click();
  expect(await violations(page)).toEqual([]);
});
