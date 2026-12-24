/**
 * Keeps the screen on, because phones stop the page when they lock it. Browsers release the lock
 * whenever the page is hidden, so it is taken again afterwards. Returns a function that ends it.
 */
export function keepScreenOn(): () => void {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return () => {};
  let isOver = false;
  let lock: WakeLockSentinel | undefined;
  const release = () => void lock?.release().catch(() => {});

  async function take() {
    if (document.visibilityState !== "visible") return;
    try {
      const taken = await navigator.wakeLock.request("screen");
      release();
      lock = taken;
      if (isOver) release();
    } catch {
      // Refused, for example to save the battery. The job works without it.
    }
  }

  const retake = () => void take();
  document.addEventListener("visibilitychange", retake);
  retake();
  return () => {
    isOver = true;
    document.removeEventListener("visibilitychange", retake);
    release();
  };
}
