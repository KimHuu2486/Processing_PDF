import { useSyncExternalStore } from "react";

/** Returns null for a fragment that is not a route, such as an anchor. */
export function parseRoute(hash: string): string | null {
  const fragment = hash.replace(/^#/, "");
  if (fragment !== "" && !fragment.startsWith("/")) return null;
  return fragment.split("?")[0].replace(/\/+$/, "") || "/";
}

let current = { route: "/", hash: "#/" };
/** The route the user asked for while the current one was held. */
let requested: string | null = null;
/** A route the app opens itself, after it has taken care of the work. */
let allowed: string | null = null;
const holds = new Set<symbol>();
const listeners = new Set<() => void>();

/** Reads the address. Repeating it changes nothing, so it can run in every snapshot. */
function update() {
  const { hash } = window.location;
  const route = parseRoute(hash);
  // Other fragments leave the user where they are.
  if (route === null) return;
  if (route === current.route) requested = null;
  else if (holds.size > 0 && route !== allowed) requested = route;
  else {
    current = { route, hash };
    requested = null;
    allowed = null;
  }
}

const notify = () => listeners.forEach((listener) => listener());

function subscribe(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  window.addEventListener("hashchange", onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
    window.removeEventListener("hashchange", onStoreChange);
  };
}

export function useHashRoute() {
  return useSyncExternalStore(subscribe, () => {
    update();
    return current.route;
  });
}

/** Whether the user is trying to leave a route that is held. */
export function useLeaving() {
  return useSyncExternalStore(subscribe, () => {
    update();
    return requested !== null;
  });
}

/** Keeps the current route until the user confirms. Returns the release function. */
export function holdRoute(): () => void {
  const hold = Symbol();
  holds.add(hold);
  return () => {
    holds.delete(hold);
  };
}

export function answerLeaving(leave: boolean) {
  if (requested === null) return;
  if (leave) current = { route: requested, hash: window.location.hash };
  else window.history.replaceState(null, "", current.hash);
  requested = null;
  notify();
}

/** Opens a route without asking about unsaved work. */
export function goToRoute(route: string) {
  allowed = route;
  window.location.hash = route;
}
