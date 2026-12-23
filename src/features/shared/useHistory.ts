import { useState } from "react";

interface History<T> {
  past: readonly T[];
  present: T;
  future: readonly T[];
}

/** Undo and redo for the edits of one screen. */
export function useHistory<T>(initial: T) {
  const [history, setHistory] = useState<History<T>>({ past: [], present: initial, future: [] });
  return {
    present: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    change: (next: T) =>
      setHistory((old) =>
        Object.is(old.present, next)
          ? old
          : { past: [...old.past, old.present], present: next, future: [] },
      ),
    undo: () =>
      setHistory((old) =>
        old.past.length === 0
          ? old
          : {
              past: old.past.slice(0, -1),
              present: old.past.at(-1) as T,
              future: [old.present, ...old.future],
            },
      ),
    redo: () =>
      setHistory((old) =>
        old.future.length === 0
          ? old
          : { past: [...old.past, old.present], present: old.future[0], future: old.future.slice(1) },
      ),
    reset: (present: T) => setHistory({ past: [], present, future: [] }),
  };
}
