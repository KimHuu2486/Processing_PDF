// What the server specs share: a client address per test, a check of every request, and page actions.
import { test as base, expect, type Page, type Request } from "@playwright/test";

import { openTool, upload, type UploadFile } from "../support/app";
import { requestViolation } from "../support/privacy";
import { API_ORIGIN } from "./origin";
import { CONTROL, type ProxyMode } from "./proxy";

let last = 0;

/** The limits of the server count by address. A run never repeats one within the ten minutes they last. */
function nextAddress() {
  const seconds = Math.floor(Date.now() / 1000) % 65_536;
  last = (last + 1) % 250;
  return `10.${seconds >> 8}.${seconds & 255}.${last + 1}`;
}

interface Server {
  /** Address of the browser in the eyes of the backend. */
  readonly clientAddress: string;
  /** Lets the proxy in front of the backend fail. Every test starts with "up". */
  set(mode: ProxyMode): Promise<void>;
}

interface Traffic {
  /** Requests to the server, oldest first, as "POST /v1/jobs/repair". */
  readonly calls: string[];
  readonly count: (call: string | RegExp) => number;
}

const pathOf = (request: Request) => `${request.method()} ${new URL(request.url()).pathname}`;

export const test = base.extend<{ server: Server; traffic: Traffic }>({
  server: [
    async ({ playwright }, use) => {
      const control = await playwright.request.newContext();
      const clientAddress = nextAddress();
      const set = async (state: object) => {
        expect((await control.put(`${API_ORIGIN}${CONTROL}`, { data: state })).ok()).toBe(true);
      };
      await set({ mode: "up", address: clientAddress });
      await use({ clientAddress, set: (mode) => set({ mode }) });
      await control.dispose();
    },
    { auto: true },
  ],
  traffic: [
    async ({ context, baseURL }, use) => {
      const calls: string[] = [];
      const violations: string[] = [];
      const tokens: string[] = [];
      const urls: string[] = [];
      context.on("request", (request) => {
        const url = request.url();
        urls.push(url);
        if (url.startsWith(API_ORIGIN)) return void calls.push(pathOf(request));
        const violation = requestViolation({ url, method: request.method(), hasBody: request.postDataBuffer() !== null }, baseURL!);
        if (violation) violations.push(violation);
      });
      context.on("response", async (response) => {
        if (response.status() !== 202) return;
        const { token } = (await response.json().catch(() => ({}))) as { token?: string };
        if (token) tokens.push(token);
      });
      await use({
        calls,
        count: (call) => calls.filter((seen) => (typeof call === "string" ? seen === call : call.test(seen))).length,
      });
      expect(violations, "only the app and its server may be contacted").toEqual([]);
      for (const token of tokens) expect(urls.filter((url) => url.includes(token)), "a token in an address").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Opens a tool with a file, up to the point where the main button can be pressed. */
export async function openWith(page: Page, route: string, title: string, file: UploadFile) {
  await openTool(page, route, title);
  await upload(page, file);
  await expect(page.getByRole("heading", { name: "Cần biết trước" })).toBeVisible();
}

/** Agrees to the upload in the dialog. */
export async function agree(page: Page) {
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Tải lên và xử lý" }).click();
  await expect(dialog).toHaveCount(0);
}

export async function start(page: Page, action: string) {
  await button(page, action).click();
  await agree(page);
}

export async function downloadResult(page: Page): Promise<{ name: string; bytes: Buffer }> {
  const link = page.getByRole("link", { name: "Tải xuống", exact: true });
  await expect(link).toBeVisible({ timeout: 100_000 });
  const waiting = page.waitForEvent("download");
  await link.click();
  const download = await waiting;
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
  return { name: download.suggestedFilename(), bytes: Buffer.concat(chunks) };
}
