// The service worker against a host that changes its build and goes away.
import { execFileSync } from "node:child_process";

import type { Page } from "@playwright/test";

import { makePdf } from "./fixtures";
import { expectPdfDownload, pdfFile, upload } from "./support/app";
import { MOUNTS } from "./support/mounts";
import { makeNextBuild, startSite, type Site } from "./support/site";
import { load, routes, run } from "./support/states";
import { expect, test as base } from "./support/test";

const [, SUBPATH] = MOUNTS;
const test = base.extend<{ site: Site; servedUnder: string }>({
  servedUnder: [SUBPATH, { option: true }],
  // eslint-disable-next-line no-empty-pattern -- Playwright reads the names of the fixtures here.
  site: async ({}, provide) => {
    const site = await startSite("dist");
    await provide(site);
    await site.goOffline();
  },
  baseURL: async ({ site, servedUnder }, provide) => provide(site.origin + servedUnder.slice(1)),
});
test.use({ serviceWorkers: "allow" });

const COMPLETE = "Các công cụ xử lý trên máy đã dùng được khi không có mạng.";
const NEW_VERSION = "Có phiên bản mới.";

/** Visits only the privacy page, so that no tool was ever opened. */
async function store(page: Page) {
  await page.goto("./#/privacy");
  await expect(page.getByText(COMPLETE, { exact: true })).toBeVisible({ timeout: 30_000 });
}

const buildOf = (page: Page) => page.evaluate(() => document.documentElement.dataset.build ?? "first");
const cacheNames = (page: Page) => page.evaluate(() => caches.keys());
const storedPaths = (page: Page) =>
  page.evaluate(async () => {
    const paths: string[] = [];
    for (const name of await caches.keys()) {
      for (const { url } of await (await caches.open(name)).keys()) paths.push(new URL(url).pathname);
    }
    return paths.sort();
  });
const isUpdateWaiting = (page: Page) =>
  page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));

for (const mount of MOUNTS) {
  test.describe(`under ${mount}`, () => {
    test.use({ servedUnder: mount });

    test("the app opens and works without a network after one visit", async ({ page, site }) => {
      await store(page);
      await site.goOffline();
      await page.reload();
      await expect(page.getByText(COMPLETE, { exact: true })).toBeVisible();
      await page.goto("./#/merge");
      await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
      await page.getByRole("button", { name: "Gộp PDF" }).click();
      expect((await expectPdfDownload(page)).pages).toHaveLength(2);
    });
  });
}

test("every tool works without a network, although none was opened before", async ({ context, page, site }) => {
  test.setTimeout(120_000);
  await store(page);
  await site.goOffline();
  const tools = routes.filter(({ loaded }) => loaded);
  const runAll = async (queue: typeof tools) => {
    const tab = await context.newPage();
    for (let route = queue.shift(); route; route = queue.shift()) {
      const current = route;
      await test.step(current.route, async () => {
        await tab.goto("about:blank");
        await tab.goto(`./#/${current.route}`);
        await load(tab, current);
        await run(tab, current);
      });
    }
  };
  // Firefox gives the mouse to one tab during a drag, and clicks in other tabs are lost.
  const needsMouse = ({ route }: (typeof tools)[number]) => route === "redact";
  // Two tabs at a time.
  const queue = tools.filter((route) => !needsMouse(route));
  await Promise.all([runAll(queue), runAll(queue)]);
  await runAll(tools.filter(needsMouse));
});

test("only files of the app are stored, and other requests are left alone", async ({ page, site }) => {
  await store(page);
  const before = await storedPaths(page);
  expect(before).toContain(SUBPATH);
  const own = /^\/Processing_PDF\/(|theme-bootstrap\.js|manifest\.webmanifest|icons\/[\w-]+\.(png|svg)|licenses\/[\w-]+\.txt|(assets|pdfjs)\/.+)$/;
  expect(before.filter((path) => !own.test(path))).toEqual([]);
  await page.goto("./#/merge");
  await upload(page, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
  await page.getByRole("button", { name: "Gộp PDF" }).click();
  await expectPdfDownload(page);
  expect(await storedPaths(page)).toEqual(before);
  // A path that is no file of the app goes to the network, so it fails without one.
  await site.goOffline();
  const answer = await page.evaluate(() => fetch("./index.html").then(() => "answered", () => "failed"));
  expect(answer).toBe("failed");
});

test("a new version waits for the user, and a tab with a file keeps its own", async ({ context, page, site }, info) => {
  await store(page);
  const working = await context.newPage();
  await working.goto("./#/merge");
  await upload(working, [pdfFile("a.pdf", await makePdf(1)), pdfFile("b.pdf", await makePdf(1))]);
  await expect(working.getByRole("button", { name: "Gộp PDF" })).toBeEnabled();

  makeNextBuild("dist", info.outputPath("next"));
  site.deploy(info.outputPath("next"));
  await page.reload();
  await expect(page.getByText(NEW_VERSION)).toBeVisible({ timeout: 30_000 });
  expect(await buildOf(page)).toBe("first");
  await expect(working.getByText(NEW_VERSION)).toHaveCount(0);

  await page.getByRole("button", { name: "Dùng phiên bản mới" }).click();
  await expect.poll(() => buildOf(page).catch(() => "loading")).toBe("next");
  await expect(page.getByText(NEW_VERSION)).toHaveCount(0);

  // The host has none of these files any more. The first run also loads the worker code of the old build.
  expect(await buildOf(working)).toBe("first");
  await working.getByRole("button", { name: "Gộp PDF" }).click();
  expect((await expectPdfDownload(working)).pages).toHaveLength(2);
  await working.evaluate(() => (location.hash = "#/crop"));
  await expect(working.getByRole("button", { name: "Bỏ thay đổi" }).or(working.getByRole("heading", { level: 1, name: "Cắt lề PDF" })).first()).toBeVisible();
  expect(await cacheNames(page)).toHaveLength(2);

  await working.close();
  await page.reload();
  await expect.poll(async () => (await cacheNames(page)).length).toBe(1);
  await expect(page.getByText(COMPLETE, { exact: true })).toBeVisible();
});

test("a new version takes over at the next start", async ({ context, page, site }, info) => {
  await store(page);
  makeNextBuild("dist", info.outputPath("next"));
  site.deploy(info.outputPath("next"));
  await page.goto("about:blank");
  await page.goto("./#/merge");
  await expect.poll(() => isUpdateWaiting(page), { timeout: 30_000 }).toBe(true);
  // No offer beside a tool.
  await expect(page.getByText(NEW_VERSION)).toHaveCount(0);
  expect(await buildOf(page)).toBe("first");
  await page.close();
  const next = await context.newPage();
  await expect
    .poll(async () => {
      await next.goto("about:blank");
      await next.goto("./#/privacy");
      return buildOf(next);
    })
    .toBe("next");
  await expect(next.getByText(COMPLETE, { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await cacheNames(next)).length).toBe(1);
});

test("a build that switches the worker off removes it and its files", async ({ context, page, site }, info) => {
  test.setTimeout(60_000);
  await store(page);
  const folder = info.outputPath("off");
  execFileSync("node_modules/.bin/vite", ["build", "--outDir", folder, "--logLevel", "error"], {
    env: { ...process.env, VITE_SERVICE_WORKER: "off", NODE_ENV: "production" },
  });
  site.deploy(folder);
  await page.reload();
  await expect(page.getByText(NEW_VERSION)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Dùng phiên bản mới" }).click();
  await expect(page.getByText("Trình duyệt này chưa lưu ứng dụng, nên cần có mạng để mở trang.")).toBeVisible();
  await page.close();
  const next = await context.newPage();
  await next.goto("./");
  await expect(next.getByRole("heading", { level: 1, name: "Công cụ PDF" })).toBeVisible();
  await expect.poll(() => cacheNames(next)).toEqual([]);
  await expect.poll(() => next.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});

test.describe("without stored files", () => {
  test.use({ serviceWorkers: "block" });

  test("code of a build that is gone is explained, and a reload helps", async ({ page, site }, info) => {
    await page.goto("./");
    await expect(page.getByRole("heading", { level: 1, name: "Công cụ PDF" })).toBeVisible();
    makeNextBuild("dist", info.outputPath("next"));
    site.deploy(info.outputPath("next"));
    await page.evaluate(() => (location.hash = "#/merge"));
    await expect(page.getByRole("heading", { level: 1, name: "Không tải được phần này của trang" })).toBeVisible();
    await page.getByRole("button", { name: "Tải lại trang" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Gộp PDF" })).toBeVisible();
  });
});

test("the menu offers the installation only when the browser does", async ({ page, isMobile }) => {
  await page.goto("./");
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  const item = page.getByRole("menuitem", { name: "Cài ứng dụng" });
  await menu.click();
  await expect(page.getByRole("menuitem", { name: "Quyền riêng tư" })).toBeVisible();
  // Chromium may really offer it here.
  if (!isMobile && test.info().project.name !== "chromium") await expect(item).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => document.body.setAttribute("data-prompted", ""),
    });
    window.dispatchEvent(offer);
  });
  await menu.click();
  await item.click();
  await expect(page.locator("body[data-prompted]")).toHaveCount(1);
});

test("Chromium accepts the manifest and its icons", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "asks the browser through its developer protocol");
  await page.goto("./");
  const session = await page.context().newCDPSession(page);
  const manifest = await session.send("Page.getAppManifest");
  expect(manifest.errors).toEqual([]);
  expect(JSON.parse(manifest.data!)).toMatchObject({ start_url: "./", scope: "./", display: "standalone" });
  for (const { src } of (JSON.parse(manifest.data!) as { icons: { src: string }[] }).icons) {
    expect((await page.request.get(src)).ok(), src).toBe(true);
  }
  // A test profile counts as a private window, which cannot install anything.
  const { installabilityErrors } = await session.send("Page.getInstallabilityErrors");
  expect(installabilityErrors.map(({ errorId }) => errorId).filter((id) => id !== "in-incognito")).toEqual([]);
});
