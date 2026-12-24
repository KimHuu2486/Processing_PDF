import { useCallback, useState } from "react";

/** Used until the first measurement, and where there is no layout engine. */
const FALLBACK = { width: 360, height: 640 };

export function useElementSize() {
  const [size, setSize] = useState(FALLBACK);
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width === 0) return;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}
