import type { UploadRequest } from "./policy";

/**
 * The question "may these files be uploaded?" on its way to the user. The app shows `current()`
 * in a dialog; `ask` settles with the answer. Requests are asked one after the other.
 */
export function createUploadConsent() {
  let waiting: readonly { request: UploadRequest; settle: (agreed: boolean) => void }[] = [];
  const listeners = new Set<() => void>();
  const update = (next: typeof waiting) => {
    waiting = next;
    listeners.forEach((listener) => listener());
  };

  return {
    ask: (request: UploadRequest) =>
      new Promise<boolean>((resolve) => {
        const { signal } = request;
        if (signal?.aborted) return resolve(false);
        const settle = (agreed: boolean) => {
          signal?.removeEventListener("abort", refuse);
          update(waiting.filter((entry) => entry !== question));
          resolve(agreed);
        };
        const refuse = () => settle(false);
        const question = { request, settle };
        signal?.addEventListener("abort", refuse);
        update([...waiting, question]);
      }),
    current: (): UploadRequest | null => waiting[0]?.request ?? null,
    answer: (agreed: boolean) => waiting[0]?.settle(agreed),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
