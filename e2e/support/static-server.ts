// Serves a built dist/ the way a static host does, under every mount at once.
// Run directly by Node (type stripping): node e2e/support/static-server.ts
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { join, resolve } from "node:path";

import { serveFile } from "./serve.ts";

const root = resolve(process.env.E2E_DIST ?? "dist");
const port = Number(process.env.E2E_PORT ?? 4173);

await stat(join(root, "index.html")).catch(() => {
  console.error(`No build at ${root}. Run "npm run build" first.`);
  process.exit(1);
});

createServer((request, response) => void serveFile(root, request, response)).listen(port, "127.0.0.1", () =>
  console.log(`Serving ${root} on http://127.0.0.1:${port}`),
);
