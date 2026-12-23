import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const SCREENS = [
  "home",
  "home-full",
  "primitives",
  "actions",
  "simple-empty",
  "simple-files",
  "simple-batch",
  "grid",
  "grid-selected",
  "editor",
  "editor-selected",
];
const isMobile = () => test.info().project.name === "mobile";

async function open(page: Page, screen: string, { lang = "en", theme = "light" } = {}) {
  await page.addInitScript((value) => localStorage.setItem("pdf-tools.theme", value), theme);
  await page.goto(`?screen=${screen}&lang=${lang}`);
  await page.locator("h1").first().waitFor();
}

async function expectNoViolations(page: Page) {
  // Focus moves to the last sample on load; the sticky header would then cover others.
  await page.evaluate(() => window.scrollTo(0, 0));
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(
    violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((node) => node.html.slice(0, 200)) })),
  ).toEqual([]);
}

const order = (page: Page) =>
  page.locator("[data-page-id]").evaluateAll((tiles) =>
    tiles
      .sort((a, b) => Number(a.ariaPosInSet) - Number(b.ariaPosInSet))
      .slice(0, 6)
      .map((tile) => (tile as HTMLElement).dataset.pageId!.replace("page-", ""))
      .join(" "),
  );

const centre = async (page: Page, id: number) => {
  const box = (await page.locator(`[data-page-id="page-${id}"]`).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
};

test.describe("accessibility", () => {
  for (const theme of ["light", "dark"]) {
    test(`every state has no axe violations, ${theme}`, async ({ page }) => {
      test.setTimeout(120_000);
      for (const screen of SCREENS) {
        await test.step(screen, async () => {
          await open(page, screen, { theme, lang: "vi" });
          expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
          await expectNoViolations(page);
        });
      }
    });

    test(`overlays have no axe violations, ${theme}`, async ({ page }) => {
      await open(page, "simple-files", { theme });
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await expect(page.getByRole("menuitem", { name: "Workflows" })).toBeVisible();
      await expectNoViolations(page);
      await page.keyboard.press("Escape");

      await page.keyboard.press("/");
      await page.getByRole("combobox").fill("compress");
      await expect(page.getByRole("option").first()).toBeVisible();
      await expectNoViolations(page);

      await open(page, "primitives", { theme });
      await page.getByRole("button", { name: "Remove 3 areas permanently" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: /Paper size/ }).click();
      await expect(page.getByRole("option", { name: "A5" })).toBeVisible();
      await expectNoViolations(page);

      await open(page, "grid-selected", { theme });
      await page.getByRole("button", { name: "Move", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page);
    });
  }
});

test("nothing is wider than the screen and targets are at least 44 px", async ({ page }) => {
  test.setTimeout(120_000);
  const widths = isMobile() ? [320, 360, 390] : [768, 1024, 1440, 1920];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    for (const screen of SCREENS) {
      for (const lang of ["vi", "en"]) {
        await open(page, screen, { lang });
        const found = await page.evaluate(() => {
          const targets = [...document.querySelectorAll("a, button, input, [role=option]")];
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            small: targets
              .filter((element) => {
                const box = (element.closest("label") ?? element).getBoundingClientRect();
                const isHidden =
                  box.width <= 1 ||
                  element.closest(".sr-only, [aria-hidden=true]") ||
                  getComputedStyle(element).visibility === "hidden";
                // Desktop category links are 36 px rows with space around them.
                const minimum = element.closest("nav") && window.innerWidth >= 1024 ? 36 : 44;
                return !isHidden && (box.width < 43.5 || box.height < minimum - 0.5);
              })
              .map((element) => element.outerHTML.slice(0, 120)),
          };
        });
        expect(found, `${screen} ${lang} ${width}`).toEqual({ overflow: 0, small: [] });
      }
    }
  }
});

test("the click that opens a long menu does not choose an item", async ({ page }) => {
  await open(page, "primitives");
  await page.getByRole("button", { name: "Open long menu" }).click();
  await page.waitForTimeout(300);
  await expect(page.getByRole("menuitem")).toHaveCount(9);
  await page.getByRole("menuitem", { name: "A5" }).click();
  await expect(page.getByRole("menuitem")).toHaveCount(0);
});

test("file rows stay compact and keep their content inside", async ({ page }) => {
  for (const width of isMobile() ? [320, 360, 390] : [768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const lang of ["vi", "en"]) {
      await open(page, "simple-batch", { lang });
      const rows = await page.locator("[data-file-id]").evaluateAll((items) =>
        items.map((row) => {
          const box = row.getBoundingClientRect();
          const parts = [...row.querySelectorAll("*")].map((part) => part.getBoundingClientRect());
          return {
            height: box.height,
            brokenWords: [...row.querySelectorAll("p span")].flatMap((text) => {
              const node = text.firstChild;
              if (!(node instanceof Text)) return [];
              return [...node.data.matchAll(/[^\s]+/g)]
                .filter((word) => {
                  const range = document.createRange();
                  range.setStart(node, word.index);
                  range.setEnd(node, word.index + word[0].length);
                  return range.getClientRects().length > 1;
                })
                .map((word) => word[0]);
            }),
            isInside: parts.every((part) => part.left >= box.left && part.right <= box.right + 0.5),
          };
        }),
      );
      expect(rows).toHaveLength(3);
      for (const row of rows) {
        expect(row.brokenWords, `${lang} ${width}`).toEqual([]);
        expect(row.isInside, `${lang} ${width}`).toBe(true);
        expect(row.height, `${lang} ${width}`).toBeLessThan(150);
      }
    }
  }
});

test("every editor tool is visible beside both panels", async ({ page }) => {
  test.skip(isMobile(), "phones move tools to a menu");
  for (const width of [768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const lang of ["vi", "en"]) {
      await open(page, "editor-selected", { lang });
      const hidden = await page
        .getByRole("radiogroup")
        .first()
        .evaluate((group) => group.parentElement!.scrollWidth - group.parentElement!.clientWidth);
      expect(hidden, `${lang} ${width}`).toBe(0);
    }
  }
});

test("the summary lines up with the pages", async ({ page }) => {
  for (const width of isMobile() ? [360] : [768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, "grid");
    const summary = (await page.getByTitle(/tenancy/).boundingBox())!;
    expect(summary.x, `${width}`).toBeCloseTo((await centre(page, 1)).box.x, 0);
  }
});

test("a 600-page grid keeps a small DOM while scrolling", async ({ page }) => {
  await open(page, "grid-600");
  const list = page.getByRole("listbox");
  const tiles = page.locator("[data-page-id]");
  const counts: number[] = [];
  for (const part of [0, 0.25, 0.5, 0.75, 1]) {
    await list.evaluate((element, to) => element.scrollTo(0, element.scrollHeight * to), part);
    await expect
      .poll(() =>
        list.evaluate((element) => {
          const { top, bottom } = element.getBoundingClientRect();
          return [...element.querySelectorAll("[data-page-id]")].some((tile) => {
            const box = tile.getBoundingClientRect();
            return box.top < bottom && box.bottom > top;
          });
        }),
      )
      .toBe(true);
    counts.push(await tiles.count());
  }
  expect(Math.max(...counts)).toBeLessThanOrEqual(isMobile() ? 30 : 60);
  await expect(page.getByRole("option", { name: "Page 600 of 600" })).toBeVisible();
  expect(await page.locator("*").count()).toBeLessThan(2500);
});

test("the keyboard moves pages and keeps the focus on them", async ({ page }) => {
  await open(page, "grid");
  await page.locator('[data-page-id="page-1"]').focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect.poll(() => order(page)).toBe("2 1 3 4 5 6");
  await expect(page.locator('[data-page-id="page-1"]')).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.locator('[data-page-id="page-24"]')).toBeFocused();
  await expect(page.locator('[data-page-id="page-24"]')).toBeInViewport({ ratio: 0.95 });
  await page.keyboard.press("Control+z");
  await expect.poll(() => order(page)).toBe("1 2 3 4 5 6");
});

test("a mouse drags the selected pages", async ({ page }) => {
  test.skip(isMobile(), "mouse only");
  await open(page, "grid-selected");
  const from = await centre(page, 2);
  const to = await centre(page, 5);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y, { steps: 3 });
  await expect(page.getByTestId("page-drag-preview")).toContainText("2");
  await page.mouse.move(to.box.x + to.box.width - 10, to.y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => order(page)).toBe("1 4 5 2 3 6");
  await expect(page.locator("[data-page-id][aria-selected=true]")).toHaveCount(2);
});

test("a mouse drag scrolls at the edge of the grid", async ({ page }) => {
  test.skip(isMobile(), "mouse only");
  await open(page, "grid-600");
  const from = await centre(page, 1);
  const list = page.getByRole("listbox");
  const box = (await list.boundingBox())!;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, box.y + box.height - 6, { steps: 4 });
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(600);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("page-drag-preview")).toHaveCount(0);
  await page.mouse.up();
  await list.evaluate((element) => element.scrollTo(0, 0));
  await expect.poll(() => order(page)).toBe("1 2 3 4 5 6");
});

async function touchscreen(page: Page) {
  const client = await page.context().newCDPSession(page);
  return (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x === undefined ? [] : [{ x, y: y! }],
    });
}

test("an immediate touch movement scrolls and selects nothing", async ({ page }) => {
  test.skip(!isMobile(), "touch only");
  await open(page, "grid");
  const touch = await touchscreen(page);
  const list = page.getByRole("listbox");

  const start = await centre(page, 5);
  await touch("touchStart", start.x, start.y);
  for (let step = 1; step <= 8; step += 1) await touch("touchMove", start.x, start.y - step * 20);
  await touch("touchEnd");
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(60);
  expect(await order(page)).toBe("1 2 3 4 5 6");
  await expect(page.locator("[aria-selected=true]")).toHaveCount(0);
});

test("a long press drags without scrolling", async ({ page }) => {
  test.skip(!isMobile(), "touch only");
  await open(page, "grid");
  const touch = await touchscreen(page);
  const list = page.getByRole("listbox");
  const from = await centre(page, 1);
  // Mostly vertical, where the browser would otherwise scroll.
  const to = await centre(page, 5);
  await touch("touchStart", from.x, from.y);
  await expect(page.getByTestId("page-drag-preview")).toBeVisible();
  for (let step = 1; step <= 6; step += 1) {
    await touch(
      "touchMove",
      from.x + ((to.x + 30 - from.x) * step) / 6,
      from.y + ((to.y - from.y) * step) / 6,
    );
  }
  await touch("touchEnd");
  await expect.poll(() => order(page)).toBe("2 3 4 5 1 6");
  expect(await list.evaluate((element) => element.scrollTop)).toBe(0);
});

test("the keyboard reorders files from the handle", async ({ page }) => {
  await open(page, "simple-files");
  const names = () =>
    page
      .getByRole("list", { name: "Files" })
      .locator("[data-file-id]")
      .evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.fileId).join(""));
  const handle = page.locator('[data-file-id="a"] button').first();
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  await expect.poll(names).toBe("bac");
  await expect(handle).toBeFocused();

  await page.keyboard.press("Space");
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  expect(await names()).toBe("bac");
});

test("focus is never hidden behind the header or the action bar", async ({ page }) => {
  await open(page, "simple-files");
  await page.setViewportSize({ width: isMobile() ? 360 : 1024, height: 520 });
  let visited = 0;
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press("Tab");
    const state = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement;
      const box = (element.closest("label") ?? element).getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const isBody = element === document.body;
      return {
        name: element.outerHTML.slice(0, 160),
        isBody,
        isVisible:
          isBody || element.matches("input[type=file]") || Boolean(top && (element.contains(top) || top.contains(element))),
      };
    });
    if (state.isBody) break;
    visited += 1;
    expect(state.isVisible, state.name).toBe(true);
  }
  expect(visited).toBeGreaterThan(10);
});

test("the stored theme is painted before the app starts", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("pdf-tools.theme", "dark"));
  await page.route("**/*.js", (route) =>
    route.request().url().includes("theme-bootstrap") ? route.continue() : route.abort(),
  );
  await page.goto("?screen=home", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator('meta[name="theme-color"]')).not.toHaveAttribute("content", "#ffffff");
});
