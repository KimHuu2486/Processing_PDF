// The request handler of a static host that serves one folder under every mount at once.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, normalize, resolve, sep } from "node:path";

import { MOUNTS } from "./mounts.ts";

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

export async function serveFile(folder: string, request: IncomingMessage, response: ServerResponse) {
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  const mount = [...MOUNTS].sort((a, b) => b.length - a.length).find((prefix) => pathname.startsWith(prefix))!;
  if (MOUNTS.some((prefix) => prefix !== "/" && `${pathname}/` === prefix)) {
    response.writeHead(301, { location: `${pathname}/` }).end();
    return;
  }
  const relative = normalize(decodeURIComponent(pathname.slice(mount.length)) || "index.html");
  const file = resolve(folder, relative);
  const info = file.startsWith(folder + sep) ? await stat(file).catch(() => null) : null;
  if (!info?.isFile()) {
    response.writeHead(404).end("Not found");
    return;
  }
  response.writeHead(200, {
    "content-type": types[extname(file)] ?? "application/octet-stream",
    "content-length": info.size,
  });
  createReadStream(file).pipe(response);
}
