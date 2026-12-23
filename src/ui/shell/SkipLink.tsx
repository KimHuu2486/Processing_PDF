import { useStrings } from "../uiContext";

/** A button, because a `#main` link would be read as a route by the hash router. */
export function SkipLink() {
  const strings = useStrings();
  return (
    <button
      type="button"
      onClick={() => document.getElementById("main")?.focus()}
      className="sr-only focus:not-sr-only focus:absolute focus:top-1.5 focus:left-2 focus:z-30 focus:min-h-11 focus:rounded-md focus:bg-surface focus:px-4 focus:font-semibold focus:shadow-overlay"
    >
      {strings.skipToContent}
    </button>
  );
}
