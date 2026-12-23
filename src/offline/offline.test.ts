import { beforeEach, describe, expect, it, vi } from "vitest";

import { createOffline } from "./offline";

class FakeWorker extends EventTarget {
  state: ServiceWorkerState;
  sent: { type: string }[] = [];
  port?: MessagePort;
  constructor(state: ServiceWorkerState) {
    super();
    this.state = state;
  }
  postMessage(message: { type: string }, ports?: MessagePort[]) {
    this.sent.push(message);
    this.port = ports?.[0];
  }
  become(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
  update = vi.fn(async () => undefined);
  find() {
    this.installing = new FakeWorker("installing");
    this.dispatchEvent(new Event("updatefound"));
    return this.installing;
  }
}

let registration: FakeRegistration;
let container: EventTarget;
const reload = vi.fn();
const start = async (register: () => Promise<unknown> = async () => registration) => {
  container = Object.assign(new EventTarget(), { register });
  const offline = createOffline({ container: container as unknown as ServiceWorkerContainer, reload });
  await offline.start();
  return offline;
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  registration = new FakeRegistration();
  reload.mockClear();
});

describe("offline storage", () => {
  it("says nothing is stored until it is", async () => {
    registration.installing = new FakeWorker("installing");
    const offline = await start();
    expect(offline.get()).toEqual({ storage: "storing", hasUpdate: false });
    const worker = registration.installing!;
    registration.installing = null;
    registration.active = worker;
    worker.become("activated");
    expect(worker.sent).toEqual([{ type: "store" }]);
    worker.port!.postMessage("partly");
    await settled();
    expect(offline.get().storage).toBe("partly");
    worker.port!.postMessage("complete");
    await settled();
    expect(offline.get()).toEqual({ storage: "complete", hasUpdate: false });
  });

  it("goes back to nothing when the first installation fails", async () => {
    registration.installing = new FakeWorker("installing");
    const offline = await start();
    registration.installing.become("redundant");
    expect(offline.get().storage).toBe("none");
  });

  it("stays without storage when the browser refuses or blocks it", async () => {
    expect((await start(async () => Promise.reject(new Error("no")))).get().storage).toBe("none");
    expect((await start(async () => undefined)).get().storage).toBe("none");
  });
});

describe("updates", () => {
  beforeEach(() => {
    registration.active = new FakeWorker("activated");
  });

  it("announces a new version once it is stored, and never reloads by itself", async () => {
    const offline = await start();
    const next = registration.find();
    expect(offline.get().hasUpdate).toBe(false);
    registration.waiting = next;
    next.become("installed");
    expect(offline.get().hasUpdate).toBe(true);
    next.become("activated");
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads after the agreed version took over", async () => {
    registration.waiting = new FakeWorker("installed");
    const offline = await start();
    expect(offline.get().hasUpdate).toBe(true);
    offline.applyUpdate();
    expect(registration.waiting.sent).toEqual([{ type: "activate" }]);
    expect(reload).not.toHaveBeenCalled();
    registration.waiting.become("activated");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("reloads once, also when the browser reports only that another worker is in charge", async () => {
    registration.waiting = new FakeWorker("installed");
    const offline = await start();
    offline.applyUpdate();
    // Firefox never reports a worker that removes itself as activated.
    registration.waiting.become("activating");
    expect(reload).not.toHaveBeenCalled();
    container.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledOnce();
    registration.waiting.become("activated");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("just reloads when another tab already applied it", async () => {
    const offline = await start();
    offline.applyUpdate();
    expect(reload).toHaveBeenCalledOnce();
  });
});
