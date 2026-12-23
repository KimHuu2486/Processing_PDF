// @vitest-environment node
import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Build } from "./build";
import { createFileStore } from "./fileStore";

const SCOPE = "https://example.test/Processing_PDF/";
const hash = (text: string) => createHash("sha256").update(text).digest("base64");

/** Cache storage in memory, with the parts that the worker uses. */
function fakeCaches() {
  const all = new Map<string, Map<string, Response>>();
  const keyOf = (request: string | Request) => (typeof request === "string" ? request : request.url);
  return {
    all,
    open: async (name: string) => {
      if (!all.has(name)) all.set(name, new Map());
      const files = all.get(name)!;
      return {
        match: async (request: string) => files.get(keyOf(request))?.clone(),
        put: async (request: string, response: Response) => void files.set(keyOf(request), response),
        keys: async () => [...files.keys()].map((url) => ({ url })),
      };
    },
    keys: async () => [...all.keys()],
    delete: async (name: string) => all.delete(name),
  };
}

let caches: ReturnType<typeof fakeCaches>;
let site: Record<string, string>;
const load = vi.fn(async (url: string) => {
  const path = url.slice(SCOPE.length);
  return path in site
    ? new Response(site[path], { headers: { "content-type": "text/javascript", "x-frame-options": "DENY" } })
    : new Response("Not found", { status: 404 });
});

const build = (id: string, now: Record<string, string>, later: Record<string, string> = {}): Build => ({
  id,
  now: Object.entries(now).map(([path, text]) => [path, hash(text)]),
  later: Object.entries(later).map(([path, text]) => [path, hash(text)]),
});
const store = (files: Build, scope = SCOPE) =>
  createFileStore({ scope, build: files, caches: caches as unknown as CacheStorage, load });
const request = (path: string, options: { method?: string; mode?: string } = {}) =>
  ({ url: new URL(path, SCOPE).href, method: "GET", mode: "cors", ...options }) as Request;
const text = async (answer: Promise<Response> | null) => (await answer)?.text();

const FIRST = { "": "<html>1", "assets/app-1.js": "app 1", "assets/tool-1.js": "tool 1" };
const SECOND = { "": "<html>2", "assets/app-2.js": "app 2", "assets/tool-1.js": "tool 1" };

beforeEach(() => {
  caches = fakeCaches();
  site = { ...FIRST, "pdfjs/6/cmaps/A.bcmap": "map" };
  load.mockClear();
});

describe("storing", () => {
  it("stores the app, and works without the network afterwards", async () => {
    const files = store(build("1", FIRST));
    await files.storeNow();
    load.mockRejectedValue(new TypeError("offline"));
    expect(await text(files.answer(request("", { mode: "navigate" })))).toBe("<html>1");
    expect(await text(files.answer(request("index.html", { mode: "navigate" })))).toBe("<html>1");
    const tool = await files.answer(request("assets/tool-1.js"));
    expect(tool!.headers.get("content-type")).toBe("text/javascript");
    expect(tool!.headers.get("x-frame-options")).toBe("DENY");
    load.mockReset().mockImplementation(async (url) => new Response(site[url.slice(SCOPE.length)] ?? "", { status: url.slice(SCOPE.length) in site ? 200 : 404 }));
  });

  it("refuses a file that is missing or belongs to another build", async () => {
    site["assets/app-1.js"] = "<html>another build";
    await expect(store(build("1", FIRST)).storeNow()).rejects.toThrow("assets/app-1.js");
    site = { ...FIRST };
    await expect(store(build("2", { ...FIRST, "assets/gone.js": "x" })).storeNow()).rejects.toThrow("assets/gone.js");
  });

  it("takes unchanged files from the last build instead of the network", async () => {
    await store(build("1", FIRST)).storeNow();
    site = SECOND;
    load.mockClear();
    await store(build("2", SECOND)).storeNow();
    expect(load.mock.calls.map(([url]) => url.slice(SCOPE.length)).sort()).toEqual(["", "assets/app-2.js"]);
  });

  it("stores the rest later, goes on where it stopped, and knows when it is complete", async () => {
    const later = { "pdfjs/6/cmaps/A.bcmap": "map", "pdfjs/6/cmaps/B.bcmap": "map b" };
    const files = store(build("1", FIRST, later));
    await files.storeNow();
    expect(await files.isComplete()).toBe(false);
    await expect(files.storeLater()).rejects.toThrow("B.bcmap");
    site["pdfjs/6/cmaps/B.bcmap"] = "map b";
    load.mockClear();
    await files.storeLater();
    expect(load).toHaveBeenCalledTimes(1);
    expect(await files.isComplete()).toBe(true);
  });
});

describe("answering", () => {
  it("leaves everything alone that is not a file of the app", async () => {
    const files = store(build("1", FIRST));
    await files.storeNow();
    for (const other of [
      request("assets/app-1.js", { method: "POST" }),
      request("https://api.example.test/v1/jobs"),
      request("https://api.example.test/Processing_PDF/assets/app-1.js"),
      request("/v1/jobs"),
      request("/assets/app-1.js"),
      request("v1/jobs/1/result"),
      request("assets/app-1.js?x=1"),
      request("other.html", { mode: "navigate" }),
      request("licenses/unknown.txt"),
    ]) {
      expect(files.answer(other), `${other.method} ${other.url}`).toBeNull();
    }
    load.mockClear();
    expect(load).not.toHaveBeenCalled();
  });

  it("gives an old tab its old files while the new page is served", async () => {
    await store(build("1", FIRST)).storeNow();
    site = SECOND;
    const files = store(build("2", SECOND));
    await files.storeNow();
    expect(await text(files.answer(request("", { mode: "navigate" })))).toBe("<html>2");
    expect(await text(files.answer(request("assets/app-1.js")))).toBe("app 1");
  });

  it("asks the network for a file that is not stored, and does not keep the answer", async () => {
    const files = store(build("1", FIRST, { "pdfjs/6/cmaps/A.bcmap": "map" }));
    await files.storeNow();
    expect(await text(files.answer(request("pdfjs/6/cmaps/A.bcmap")))).toBe("map");
    expect(await files.isComplete()).toBe(false);
  });
});

describe("removing", () => {
  it("removes other builds of this app and nothing else on the origin", async () => {
    await store(build("1", FIRST)).storeNow();
    await caches.open("someone-else");
    // GitHub Pages serves every project of a user from one origin.
    site = FIRST;
    await caches.open("pdf-tools:https://example.test/:1");
    const files = store(build("2", FIRST));
    await files.storeNow();
    await files.removeOthers();
    expect([...caches.all.keys()].sort()).toEqual([
      "pdf-tools:https://example.test/:1",
      `pdf-tools:${SCOPE}:2`,
      "someone-else",
    ]);
    await files.removeAll();
    expect([...caches.all.keys()].sort()).toEqual(["pdf-tools:https://example.test/:1", "someone-else"]);
  });
});
