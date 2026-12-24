import { useSyncExternalStore } from "react";

import type { Ink } from "./ink";

/** Only what the user asked to keep. It never leaves the browser. */
const KEY = "pdf-tools.signatures";
const LIMIT = 5;
const PREFIX = "data:image/png;base64,";

export interface SavedSignature extends Ink {
  readonly id: string;
}

interface Entry {
  readonly id: string;
  readonly url: string;
  readonly width: number;
  readonly height: number;
}

const NONE: readonly SavedSignature[] = [];
const listeners = new Set<() => void>();
let cache: { stored: string | null; signatures: readonly SavedSignature[] } = { stored: null, signatures: NONE };

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // Storage can be blocked.
  }
}

function isEntry(value: unknown): value is Entry {
  if (typeof value !== "object" || value === null) return false;
  const { id, url, width, height } = value as Record<string, unknown>;
  const isLength = (side: unknown) => typeof side === "number" && side > 0;
  return typeof id === "string" && typeof url === "string" && url.startsWith(PREFIX) && isLength(width) && isLength(height);
}

function entries(stored: string | null): Entry[] {
  try {
    const value: unknown = JSON.parse(stored ?? "[]");
    return Array.isArray(value) ? value.filter(isEntry) : [];
  } catch {
    return [];
  }
}

function toSignature({ id, url, width, height }: Entry): SavedSignature[] {
  try {
    const bytes = Uint8Array.from(atob(url.slice(PREFIX.length)), (character) => character.charCodeAt(0));
    return [{ id, width, height, blob: new Blob([bytes], { type: "image/png" }) }];
  } catch {
    return [];
  }
}

function signatures(): readonly SavedSignature[] {
  const stored = read();
  if (cache.stored !== stored) cache = { stored, signatures: entries(stored).flatMap(toSignature) };
  return cache.signatures;
}

/** False if the browser did not keep it. */
function write(next: readonly Entry[]): boolean {
  try {
    if (next.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  } finally {
    listeners.forEach((listener) => listener());
  }
}

const dataUrlOf = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error as Error);
    reader.readAsDataURL(blob);
  });

/** Keeps the newest five. False if the browser refused. */
export async function saveSignature({ blob, width, height }: Ink): Promise<boolean> {
  try {
    const entry = { id: crypto.randomUUID(), url: await dataUrlOf(blob), width, height };
    return write([entry, ...entries(read())].slice(0, LIMIT));
  } catch {
    return false;
  }
}

export function deleteSaved(id: string): void {
  write(entries(read()).filter((entry) => entry.id !== id));
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Newest first. */
export const useSavedSignatures = () => useSyncExternalStore(subscribe, signatures);
