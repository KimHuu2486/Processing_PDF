import type { Build, StoredFile } from "./build";

export interface FileStoreOptions {
  /** URL of the folder of the app, with a slash at the end. */
  scope: string;
  build: Build;
  caches: CacheStorage;
  load: (url: string, init: RequestInit) => Promise<Response>;
}

const PARALLEL_LOADS = 6;
/** Folders whose names change with their content, so older builds have other files in them. */
const VERSIONED = /^(assets|pdfjs)\//;

const toBase64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

/** The files of one build in the cache storage of the browser. Knows nothing but files of the app. */
export function createFileStore({ scope, build, caches, load }: FileStoreOptions) {
  // Sites below other paths of the same origin have their own stores.
  const prefix = `pdf-tools:${scope}:`;
  const name = prefix + build.id;
  const listed = new Set([...build.now, ...build.later].map(([path]) => path));

  const ownNames = async () => (await caches.keys()).filter((key) => key.startsWith(prefix));

  async function fromOtherBuilds(path: string) {
    for (const key of await ownNames()) {
      const found = key === name ? undefined : await (await caches.open(key)).match(scope + path);
      if (found) return found;
    }
  }

  /** The file as this build knows it. A server that changes in the middle must not mix two builds. */
  async function fetchFile([path, hash]: StoredFile) {
    const sources = [
      () => fromOtherBuilds(path),
      () => load(scope + path, { cache: "no-cache", credentials: "same-origin" }),
    ];
    for (const source of sources) {
      const response = await source();
      if (!response?.ok) continue;
      const body = await response.arrayBuffer();
      if (toBase64(await crypto.subtle.digest("SHA-256", body)) !== hash) continue;
      const headers = new Headers(response.headers);
      // The body is no longer compressed.
      headers.delete("content-encoding");
      headers.delete("content-length");
      return new Response(body, { headers });
    }
    throw new Error(`Not the file of this build: ${path || "page"}`);
  }

  async function missing(files: readonly StoredFile[]) {
    const stored = new Set((await (await caches.open(name)).keys()).map(({ url }) => url));
    return files.filter(([path]) => !stored.has(scope + path));
  }

  /** Starts from what is already there, so an interrupted run goes on where it stopped. */
  async function store(files: readonly StoredFile[]) {
    const cache = await caches.open(name);
    const queue = await missing(files);
    const runs = Array.from({ length: PARALLEL_LOADS }, async () => {
      for (let file = queue.shift(); file; file = queue.shift()) {
        await cache.put(scope + file[0], await fetchFile(file));
      }
    });
    // One failure is enough to fail, but what the others load is kept for the next time.
    for (const run of await Promise.allSettled(runs)) if (run.status === "rejected") throw run.reason;
  }

  async function find(path: string, request: Request) {
    const own = await (await caches.open(name)).match(scope + path);
    // A tab that was opened before an update still asks for the files of its build.
    return own ?? (VERSIONED.test(path) ? await fromOtherBuilds(path) : undefined) ?? load(request.url, {});
  }

  return {
    storeNow: () => store(build.now),
    storeLater: () => store(build.later),
    isComplete: async () => (await missing(build.later)).length === 0,

    /** The answer to a request for a file of the app, or null for every other request. */
    answer(request: Request): Promise<Response> | null {
      const url = request.url.split("#")[0];
      if (request.method !== "GET" || !url.startsWith(scope)) return null;
      const path = url.slice(scope.length);
      if (request.mode === "navigate") return path === "" || path === "index.html" ? find("", request) : null;
      if (path === "" || path.includes("?")) return null;
      return listed.has(path) || VERSIONED.test(path) ? find(path, request) : null;
    },

    async removeOthers() {
      for (const key of await ownNames()) if (key !== name) await caches.delete(key);
    },
    async removeAll() {
      for (const key of await ownNames()) await caches.delete(key);
    },
  };
}
