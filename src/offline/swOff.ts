// Replaces the service worker in builds with VITE_SERVICE_WORKER=off: removes the stored files and itself.
import { createFileStore } from "./fileStore";

const worker = self as unknown as ServiceWorkerGlobalScope;
const files = createFileStore({
  scope: worker.registration.scope,
  build: { id: "off", now: [], later: [] },
  caches,
  load: () => Promise.reject(new Error("Nothing to load")),
});

worker.addEventListener("activate", (event) =>
  event.waitUntil(files.removeAll().then(() => worker.registration.unregister())),
);
worker.addEventListener("message", (event) => {
  if ((event.data as { type?: string }).type === "activate") event.waitUntil(worker.skipWaiting());
});
