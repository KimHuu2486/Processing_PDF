import { useSyncExternalStore } from "react";

// Tool ids only. File names never belong here.
const KEYS = { pinned: "pdf-tools.pinned", recent: "pdf-tools.recent" } as const;
type List = keyof typeof KEYS;

/** More than the homepage shows, because a stored tool can be hidden. */
const RECENT_LIMIT = 8;
const EMPTY: readonly string[] = [];

const cache = new Map<List, { stored: string | null; ids: readonly string[] }>();
const listeners = new Set<() => void>();

function read(list: List): string | null {
  try {
    return localStorage.getItem(KEYS[list]);
  } catch {
    return null; // Storage can be blocked.
  }
}

function parse(stored: string | null): readonly string[] {
  if (stored === null) return EMPTY;
  try {
    const value: unknown = JSON.parse(stored);
    return Array.isArray(value) && value.every((id) => typeof id === "string") ? value : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function readList(list: List): readonly string[] {
  const stored = read(list);
  const known = cache.get(list);
  if (known?.stored === stored) return known.ids;
  const ids = parse(stored);
  cache.set(list, { stored, ids });
  return ids;
}

function write(list: List, ids: readonly string[]) {
  const stored = JSON.stringify(ids);
  try {
    localStorage.setItem(KEYS[list], stored);
  } catch {
    // The choice is then not kept.
  }
  listeners.forEach((listener) => listener());
}

export function togglePinned(id: string, isPinned: boolean) {
  const others = readList("pinned").filter((entry) => entry !== id);
  write("pinned", isPinned ? [...others, id] : others);
}

export function recordRecent(id: string) {
  const others = readList("recent").filter((entry) => entry !== id);
  write("recent", [id, ...others].slice(0, RECENT_LIMIT));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useToolList = (list: List) => useSyncExternalStore(subscribe, () => readList(list));
