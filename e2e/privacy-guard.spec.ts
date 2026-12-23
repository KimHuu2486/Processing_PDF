// Proves the automatic privacy fixture catches leaks in each engine.
import { test as bare, expect } from "@playwright/test";

import { requestViolation, watchPrivacy } from "./support/privacy";
import { test } from "./support/test";

const app = "http://127.0.0.1:4173/";
const get = (url: string) => ({ url, method: "GET", hasBody: false });

bare("only static app files, blob: and data: are allowed", () => {
  for (const url of [app, `${app}assets/index-1.js`, `${app}Processing_PDF/`, `${app}Processing_PDF/assets/a.css`, `${app}pdfjs/6.2.108/wasm/openjpeg.wasm`, `${app}theme-bootstrap.js`, `${app}licenses/Be-Vietnam-Pro-OFL.txt`, "blob:x", "data:,x"]) {
    expect(requestViolation(get(url), app), url).toBeNull();
  }
  for (const url of [`${app}upload`, `${app}assets/a.js?name=secret.pdf`, "https://example.com/assets/a.js", `${app}secret.pdf`, `${app}licenses/secret.pdf`, `${app}pdfjs/secret.pdf`, `${app}pdfjs/6.2.108/other/a.js`]) {
    expect(requestViolation(get(url), app), url).not.toBeNull();
  }
  expect(requestViolation({ url: `${app}assets/a.js`, method: "POST", hasBody: true }, app)).toContain("POST");
  expect(requestViolation({ url: app, method: "GET", hasBody: true }, app)).toContain("body");
});

const leaks: [string, string][] = [
  ["a same-origin request with a body", `fetch(new URL("upload", location.href), { method: "POST", body: "secret" })`],
  ["a non-asset GET", `fetch(new URL("secret-name.pdf", location.href))`],
  ["a cross-origin request blocked by CSP", `fetch("https://example.invalid/x")`],
  ["a beacon", `navigator.sendBeacon(new URL("beacon", location.href), "secret")`],
  ["a request from a worker", `new Worker(URL.createObjectURL(new Blob(['fetch("' + location.origin + '/from-worker")'])))`],
];

for (const [name, script] of leaks) {
  bare(`the guard reports ${name}`, async ({ context, page, baseURL }) => {
    const guard = await watchPrivacy(context, baseURL!);
    await page.goto("./");
    expect(guard.violations).toEqual([]);
    await page.evaluate(`void Promise.resolve(${script}).catch(() => {})`);
    await expect.poll(() => guard.violations.length).toBeGreaterThan(0);
  });
}

test("the automatic fixture fails a test that leaks", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => fetch(new URL("secret-name.pdf", location.href)).then(() => undefined));
  test.fail(true, "the fixture's teardown must reject the request above");
});
