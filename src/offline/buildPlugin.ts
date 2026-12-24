import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import { build, type Plugin } from "vite";

import type { Build, StoredFile } from "./build";

const sha256 = (data: string | Buffer, encoding: "base64" | "hex") => createHash("sha256").update(data).digest(encoding);

/** Large and rarely read, so it is not stored for offline use. */
export const NOTICES_FILE = "licenses/third-party.txt";

/** Every file that the finished build serves to the page, except the notices. */
export function listBuild(folder: string): Build {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter((path) => path !== "sw.js" && path !== NOTICES_FILE && !path.endsWith(".map"))
    .sort()
    // Hosts may redirect index.html, so the page is stored under the address of the app.
    .map((path): StoredFile => [path === "index.html" ? "" : path, sha256(readFileSync(join(folder, path)), "base64")]);
  const isLater = ([path]: StoredFile) => path.startsWith("pdfjs/");
  return {
    id: sha256(JSON.stringify(files), "hex").slice(0, 16),
    now: files.filter((file) => !isLater(file)),
    later: files.filter(isLater),
  };
}

/** Writes sw.js next to the finished files, because it lists them with their hashes. */
export function serviceWorker(appRoot: string): Plugin {
  let folder = "";
  let isOff = false;
  let isApp = false;
  return {
    name: "service-worker",
    apply: "build",
    configResolved(config) {
      folder = resolve(config.root, config.build.outDir);
      isOff = config.env.VITE_SERVICE_WORKER === "off";
      // The operation test page has the same settings but is not the app.
      isApp = config.root === appRoot;
    },
    async closeBundle() {
      if (!isApp) return;
      const result = await build({
        configFile: false,
        logLevel: "warn",
        publicDir: false,
        build: {
          write: false,
          target: "es2022",
          lib: { entry: join(appRoot, isOff ? "src/offline/swOff.ts" : "src/offline/sw.ts"), formats: ["iife"], name: "sw" },
        },
      });
      const [{ output }] = [result].flat() as { output: { code?: string }[] }[];
      writeFileSync(join(folder, "sw.js"), `const BUILD = ${JSON.stringify(listBuild(folder))};\n${output[0].code}`);
    },
  };
}
