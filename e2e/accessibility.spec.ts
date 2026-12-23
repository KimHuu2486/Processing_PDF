import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { openTool } from "./support/app";
import { load, routes } from "./support/states";
import { expect, test } from "./support/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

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
    if (route.route === "merge") await load(page, route, { files: 12 });
    else if (route.route === "organize") await load(page, route, { pages: 24 });
    else await load(page, route);
    expect(await violations(page)).toEqual([]);
  });
}
