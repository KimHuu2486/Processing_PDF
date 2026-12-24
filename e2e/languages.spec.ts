// Every screen in both languages: empty, with files and with a result.
import { globSync } from "node:fs";

import type { Page } from "@playwright/test";

import type { Catalog } from "../src/platform/messages";
import { openTool } from "./support/app";
import { load, routes, run, setLook, titleIn } from "./support/states";
import { expect, test } from "./support/test";

async function catalogs(language: string): Promise<readonly [string, string][]> {
  const paths = globSync([`src/features/*/messages.${language}.ts`, `src/platform/messages/core.${language}.ts`]);
  const modules = await Promise.all(paths.map((path) => import(`../${path}`) as Promise<{ default: Catalog }>));
  return modules.flatMap((module) => Object.entries(module.default));
}

/** Message keys, and the texts that only the other language uses. */
async function wrongTexts(locale: "vi" | "en"): Promise<ReadonlySet<string>> {
  const own = await catalogs(locale);
  const other = await catalogs(locale === "vi" ? "en" : "vi");
  const texts = new Set(own.map(([, text]) => text));
  return new Set([...own.map(([key]) => key), ...other.map(([, text]) => text).filter((text) => !texts.has(text))]);
}

/** What the page shows and what a screen reader reads. */
const shownTexts = (page: Page) =>
  page.evaluate(() => {
    const texts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node instanceof Element) {
        for (const name of ["aria-label", "aria-description", "aria-roledescription", "title", "alt", "placeholder"]) {
          texts.push(node.getAttribute(name) ?? "");
        }
      } else if (!node.parentElement?.closest("script, style")) texts.push(node.textContent ?? "");
    }
    return [document.title, ...texts].map((text) => text.trim()).filter(Boolean);
  });

for (const locale of ["vi", "en"] as const) {
  const look = { theme: "light", locale } as const;
  for (const route of [...routes, { route: "privacy", title: "Quyền riêng tư", titleEn: "Privacy", picker: "" }]) {
    test(`${route.route || "home"} is all in ${locale}`, async ({ page }) => {
      const wrong = await wrongTexts(locale);
      const check = async () => {
        expect((await shownTexts(page)).filter((text) => wrong.has(text))).toEqual([]);
      };
      await setLook(page, look);
      await openTool(page, route.route, titleIn(route, look));
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await check();
      if (!route.loaded) return;
      await load(page, route);
      await check();
      await run(page, route);
      await check();
    });
  }
}
