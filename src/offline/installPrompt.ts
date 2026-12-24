/** Chromium only, and not in the DOM types. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

/** Keeps the offer of the browser to install the app until the user asks for it. */
export function createInstallPrompt(target: EventTarget) {
  let offer: InstallPromptEvent | null = null;
  const listeners = new Set<() => void>();
  const update = (next: typeof offer) => {
    offer = next;
    listeners.forEach((listener) => listener());
  };
  target.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    update(event as InstallPromptEvent);
  });
  target.addEventListener("appinstalled", () => update(null));

  return {
    isAvailable: () => offer !== null,
    show() {
      const current = offer;
      // An offer works once. The browser sends another one if the user declines.
      update(null);
      void current?.prompt();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
