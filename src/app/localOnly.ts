import { useSyncExternalStore } from "react";

import { privacyPolicy } from "../platform/instance";
import { tools } from "../platform/registry";

/** `leaving`: turned off, but the browser blocks connections until the page reloads. */
type LocalOnly = "on" | "off" | "leaving";

let state: LocalOnly = privacyPolicy.localOnly ? "on" : "off";
const listeners = new Set<() => void>();

export function setLocalOnly(enabled: boolean) {
  const result = privacyPolicy.setLocalOnly(enabled);
  state = result === "reload-required" ? "leaving" : enabled ? "on" : "off";
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useLocalOnly = () => useSyncExternalStore(subscribe, () => state);

const localTools = tools.filter(({ execution }) => execution !== "server");

/** The tools that can run now. Local-only mode leaves out those that need an upload. */
export function useAvailableTools() {
  return useLocalOnly() === "off" ? tools : localTools;
}
