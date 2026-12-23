// A host whose build can change and which can go away, for the service worker.
import { cpSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";

import { listBuild } from "../../src/offline/buildPlugin";
import { serveFile } from "./serve";

export interface Site {
  /** Address of the server, with a slash at the end. */
  readonly origin: string;
  deploy(folder: string): void;
  /** Every connection fails from now on, as on a device without a network. */
  goOffline(): Promise<void>;
  goOnline(): Promise<void>;
}

export async function startSite(folder: string): Promise<Site> {
  let current = resolve(folder);
  const server = createServer((request, response) => void serveFile(current, request, response));
  const listen = (port: number) => new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  await listen(0);
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}/`,
    deploy: (next) => {
      current = resolve(next);
    },
    goOffline: () =>
      new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
    goOnline: () => listen(port),
  };
}

/** A later build of the app: every file in assets/ has another name, as if all code had changed. */
export function makeNextBuild(folder: string, target: string) {
  cpSync(folder, target, { recursive: true, filter: (path) => !path.endsWith(".map") });
  const assets = readdirSync(join(target, "assets"));
  const next = new Map(assets.map((name) => [name, name.replace(/(\.\w+)$/, "-next$1")]));
  const names = new RegExp(assets.map((name) => name.replaceAll(".", "\\.")).join("|"), "g");
  const rename = (text: string) => text.replace(names, (name) => next.get(name)!);
  for (const [name, renamed] of next) {
    const from = join(target, "assets", name);
    if (/\.(js|mjs|css)$/.test(name)) writeFileSync(from, rename(readFileSync(from, "utf8")));
    renameSync(from, join(target, "assets", renamed));
  }
  const page = join(target, "index.html");
  writeFileSync(page, rename(readFileSync(page, "utf8")).replace("<html ", '<html data-build="next" '));
  const worker = join(target, "sw.js");
  writeFileSync(worker, readFileSync(worker, "utf8").replace(/^.*\n/, `const BUILD = ${JSON.stringify(listBuild(target))};\n`));
}
