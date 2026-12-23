import { useEffect, useRef } from "react";

/**
 * Moves focus to the page content when `state` changes and the focused control is gone, as when
 * the file picker makes way for the opened file.
 */
export function useMainFocus(state: unknown) {
  const last = useRef(state);
  useEffect(() => {
    if (last.current === state) return;
    last.current = state;
    if (document.activeElement && document.activeElement !== document.body) return;
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [state]);
}
