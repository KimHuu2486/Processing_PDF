import { describe, expect, it, vi } from "vitest";

import { createInstallPrompt } from "./installPrompt";

function offer() {
  const prompt = vi.fn(async () => undefined);
  return { prompt, event: Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt }) };
}

describe("install prompt", () => {
  it("is available only after the browser offers it, and once", () => {
    const target = new EventTarget();
    const installing = createInstallPrompt(target);
    expect(installing.isAvailable()).toBe(false);
    const { event, prompt } = offer();
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(installing.isAvailable()).toBe(true);
    installing.show();
    expect(prompt).toHaveBeenCalledOnce();
    expect(installing.isAvailable()).toBe(false);
  });

  it("goes away when the app is installed in another way", () => {
    const target = new EventTarget();
    const installing = createInstallPrompt(target);
    const changed = vi.fn();
    installing.subscribe(changed);
    target.dispatchEvent(offer().event);
    target.dispatchEvent(new Event("appinstalled"));
    expect(installing.isAvailable()).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
