import { useEffect, useState } from "react";

import { isTyping } from "./isTyping";

/** Smaller changes come from the browser's own bars. */
const KEYBOARD_MINIMUM = 150;
const CLOSED = { isOpen: false, inset: 0 };

/** Detects the on-screen keyboard. `inset` is how much of the layout it covers. */
export function useKeyboardInset() {
  const [state, setState] = useState(CLOSED);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    // The full height, for browsers that shrink the window itself when the keyboard opens.
    let fullHeight = window.innerHeight;
    let width = window.innerWidth;
    const update = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        fullHeight = window.innerHeight;
      }
      fullHeight = Math.max(fullHeight, window.innerHeight);
      const isZoomed = (viewport.scale ?? 1) > 1.01;
      const isOpen =
        !isZoomed &&
        isTyping(document.activeElement) &&
        fullHeight - viewport.height > KEYBOARD_MINIMUM;
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      setState((old) =>
        !isOpen ? CLOSED : old.isOpen && old.inset === inset ? old : { isOpen, inset },
      );
    };
    // activeElement is still the old field during focusout.
    const later = () => queueMicrotask(update);
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", later);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", later);
    };
  }, []);

  return state;
}
