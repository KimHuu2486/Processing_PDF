import { useSyncExternalStore } from "react";

/** Returns null for a fragment that is not a route, such as an anchor. */
export function parseRoute(hash: string): string | null {
  const fragment = hash.replace(/^#/, "");
  if (fragment !== "" && !fragment.startsWith("/")) return null;
  return fragment.split("?")[0].replace(/\/+$/, "") || "/";
}

let currentRoute = "/";

/** Other fragments leave the user where they are. */
function getSnapshot() {
  currentRoute = parseRoute(window.location.hash) ?? currentRoute;
  return currentRoute;
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("hashchange", onStoreChange);
  return () => window.removeEventListener("hashchange", onStoreChange);
}

export function useHashRoute() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
