import { useEffect } from "react";

import { holdRoute } from "../../app/useHashRoute";

/** Asks before the user leaves the page or the tool while something would be lost: edits, results or a running job. */
export function useUnsavedWork(isUnsaved: boolean) {
  useEffect(() => {
    if (!isUnsaved) return;
    const release = holdRoute();
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      release();
      window.removeEventListener("beforeunload", warn);
    };
  }, [isUnsaved]);
}
