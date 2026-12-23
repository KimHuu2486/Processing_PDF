// The service worker. The build puts the file list in front of it as `BUILD` (see buildPlugin.ts).
import type { Build } from "./build";
import { createFileStore } from "./fileStore";

declare const BUILD: Build;
const worker = self as unknown as ServiceWorkerGlobalScope;
const files = createFileStore({
  scope: worker.registration.scope,
  build: BUILD,
  caches,
  load: (url, init) => fetch(url, init),
});

worker.addEventListener("install", (event) => event.waitUntil(files.storeNow()));

/** Files of older builds stay as long as a tab of such a build may be open. */
async function cleanUp(pages: number) {
  const open = await worker.clients.matchAll({ type: "window", includeUncontrolled: true });
  const { installing, waiting } = worker.registration;
  // The next version is storing its files under another name.
  if (open.length <= pages && !installing && !waiting) await files.removeOthers();
}

worker.addEventListener("activate", (event) =>
  event.waitUntil(cleanUp(0).then(() => worker.clients.claim())),
);

worker.addEventListener("fetch", (event) => {
  const answer = files.answer(event.request);
  if (answer) event.respondWith(answer);
});

async function storeRest(port: MessagePort) {
  await cleanUp(1);
  if (!(await files.isComplete())) {
    port.postMessage("partly");
    await files.storeLater();
  }
  port.postMessage("complete");
}

worker.addEventListener("message", (event) => {
  const { type } = event.data as { type?: string };
  if (type === "activate") event.waitUntil(worker.skipWaiting());
  // Without a connection it goes on at the next start.
  if (type === "store") event.waitUntil(storeRest(event.ports[0]).catch(() => undefined));
});
