// Local tools must not send anything: only static app files may be requested.
import type { BrowserContext } from "@playwright/test";

import { MOUNTS } from "./mounts";

export interface SeenRequest {
  url: string;
  method: string;
  hasBody: boolean;
}

/** Built files, the service worker, the manifest and its icons, the theme script, the font licences, and the decoders, CMaps and fonts that PDF.js loads when a document needs them. */
const APP_FILE = /^(theme-bootstrap\.js|sw\.js|manifest\.webmanifest|icons\/[\w-]+\.(png|svg)|licenses\/[\w-]+\.txt|assets\/[^/]+|pdfjs\/[\d.]+\/(cmaps|iccs|standard_fonts|wasm)\/[\w.-]+)$/;

/** Why a request breaks the local-only promise, or null when it is harmless. */
export function requestViolation({ url, method, hasBody }: SeenRequest, baseURL: string): string | null {
  const target = new URL(url);
  if (target.protocol === "blob:" || target.protocol === "data:") return null;
  const describe = (why: string) => `${why}: ${method} ${url}`;
  const base = new URL(baseURL);
  if (target.origin !== base.origin) return describe("cross-origin request");
  if (method !== "GET" || hasBody) return describe("request with a body or non-GET method");
  if (target.search) return describe("query string");
  const isAsset = [base.pathname, ...MOUNTS].some((mount) => {
    const file = target.pathname.startsWith(mount) ? target.pathname.slice(mount.length) : null;
    return file === "" || file === "index.html" || file === "favicon.ico" || APP_FILE.test(file ?? "");
  });
  return isAsset ? null : describe("non-asset request");
}

/** Records every violation in the context, including workers, beacons, sockets and CSP blocks. */
export async function watchPrivacy(context: BrowserContext, baseURL: string): Promise<{ violations: string[] }> {
  const violations: string[] = [];
  context.on("request", (request) => {
    const violation = requestViolation(
      { url: request.url(), method: request.method(), hasBody: request.postDataBuffer() !== null },
      baseURL,
    );
    if (violation) violations.push(violation);
  });
  context.on("page", (page) => page.on("websocket", (socket) => violations.push(`websocket: ${socket.url()}`)));
  for (const page of context.pages()) page.on("websocket", (socket) => violations.push(`websocket: ${socket.url()}`));
  await context.exposeBinding("__cspViolation", (_source, blocked: string) => {
    violations.push(`blocked by CSP: ${blocked}`);
  });
  await context.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      void (window as unknown as { __cspViolation(url: string): void }).__cspViolation(event.blockedURI);
    });
  });
  return { violations };
}
