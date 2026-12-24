import { useCallback, useSyncExternalStore } from "react";

export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener("change", onChange);
      return () => list?.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false);
}

/** Phones and narrow windows: dialogs and long menus become sheets. */
export const useIsCompact = () => useMediaQuery("(max-width: 767.98px)");

/** Below this width settings live in a sheet instead of a side panel. */
export const useHasNoSidePanel = () => useMediaQuery("(max-width: 1023.98px)");
