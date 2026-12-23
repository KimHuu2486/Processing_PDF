import { useEffect, useState } from "react";

/** The section under the sticky bars. `ids` must be stable or memoised. */
export function useCurrentSection(ids: readonly string[], elementId: (id: string) => string) {
  const [current, setCurrent] = useState<string | null>(ids[0] ?? null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const root = document.documentElement;
      const isAtEnd =
        window.scrollY > 0 && Math.ceil(window.scrollY + window.innerHeight) >= root.scrollHeight;
      let found = ids[0] ?? null;
      for (const id of ids) {
        const top = document.getElementById(elementId(id))?.getBoundingClientRect().top;
        if (top !== undefined && top <= 160) found = id;
      }
      setCurrent(isAtEnd ? (ids.at(-1) ?? null) : found);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, [ids, elementId]);

  return current;
}
