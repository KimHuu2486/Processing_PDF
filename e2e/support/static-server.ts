// Serves a built dist/ the way a static host does, under every mount at once.
// Run directly by Node (type stripping): node e2e/support/static-server.ts
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

import { MOUNTS } from "./mounts.ts";

const root = resolve(process.env.E2E_DIST ?? "dist");
const port = Number(process.env.E2E_PORT ?? 4173);
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".map": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};

await stat(join(root, "index.html")).catch(() => {
  console.error(`No build at ${root}. Run "npm run build" first.`);
  process.exit(1);
});

createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  const mount = [...MOUNTS].sort((a, b) => b.length - a.length).find((prefix) => pathname.startsWith(prefix))!;
  if (MOUNTS.some((prefix) => prefix !== "/" && `${pathname}/` === prefix)) {
    response.writeHead(301, { location: `${pathname}/` }).end();
    return;
  }
  const relative = normalize(decodeURIComponent(pathname.slice(mount.length)) || "index.html");
  const file = resolve(root, relative);
  const info = file.startsWith(root + sep) ? await stat(file).catch(() => null) : null;
  if (!info?.isFile()) {
    response.writeHead(404).end("Not found");
    return;
  }
  response.writeHead(200, {
    "content-type": types[extname(file)] ?? "application/octet-stream",
    "content-length": info.size,
  });
  createReadStream(file).pipe(response);
}).listen(port, "127.0.0.1", () => console.log(`Serving ${root} on http://127.0.0.1:${port}`));
