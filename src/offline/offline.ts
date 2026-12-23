export interface OfflineState {
  /** `partly`: every tool is stored, but not all files that PDF.js needs for some documents. */
  readonly storage: "none" | "storing" | "partly" | "complete";
  readonly hasUpdate: boolean;
}

export interface OfflineOptions {
  /** Missing in some browsers and private windows. */
  container: ServiceWorkerContainer | undefined;
  reload: () => void;
}

const HOUR = 3_600_000;

/** The service worker as the page sees it: what is stored, and whether a new version waits. */
export function createOffline({ container, reload }: OfflineOptions) {
  let state: OfflineState = { storage: "none", hasUpdate: false };
  let registration: ServiceWorkerRegistration | undefined;
  const listeners = new Set<() => void>();
  const update = (next: Partial<OfflineState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  function storeRest(worker: ServiceWorker) {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }: MessageEvent<"partly" | "complete">) => update({ storage: data });
    worker.postMessage({ type: "store" }, [port2]);
  }

  function follow(worker: ServiceWorker) {
    const isFirst = !registration!.active;
    if (isFirst) update({ storage: "storing" });
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed" && !isFirst) update({ hasUpdate: true });
      if (worker.state === "activated" && isFirst) storeRest(worker);
      if (worker.state === "redundant" && isFirst) update({ storage: "none" });
    });
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async start() {
      // Browsers answer nothing at all where service workers are blocked.
      registration = await container?.register("./sw.js", { updateViaCache: "none" }).catch(() => undefined);
      if (!registration) return;
      const { active, waiting, installing } = registration;
      if (active) storeRest(active);
      if (active && waiting) update({ hasUpdate: true });
      const first = installing ?? (active ? null : waiting);
      if (first) follow(first);
      registration.addEventListener("updatefound", () => {
        if (registration!.installing) follow(registration!.installing);
      });
      // An installed app can stay open for days.
      let checked = Date.now();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible" || Date.now() - checked < HOUR) return;
        checked = Date.now();
        registration!.update().catch(() => undefined);
      });
    },

    /** Reloads this tab, with the waiting version if there is one. Other tabs go on as they are. */
    applyUpdate() {
      const waiting = registration?.waiting;
      if (!waiting) return reload();
      let isDone = false;
      const finish = () => {
        if (!isDone) reload();
        isDone = true;
      };
      // A page that was loaded past the worker sees no change of its controller, and a worker that
      // switches offline use off may go away before it counts as activated.
      container!.addEventListener("controllerchange", finish);
      waiting.addEventListener("statechange", () => {
        if (waiting.state === "activated") finish();
      });
      waiting.postMessage({ type: "activate" });
    },
  };
}
