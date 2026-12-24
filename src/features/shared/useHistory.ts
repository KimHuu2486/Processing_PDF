import { useState } from "react";

interface History<T> {
  past: readonly T[];
  present: T;
  future: readonly T[];
  /** What the last change belongs to, while further ones may join it. */
  group?: string;
}

/** Undo and redo for the edits of one screen. */
export function useHistory<T>(initial: T) {
  const [history, setHistory] = useState<History<T>>({ past: [], present: initial, future: [] });
  return {
    present: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    /** What undo and redo would bring back, to show the user where the change is. */
    previous: history.past.at(-1),
    next: history.future.at(0),
    /** Changes in a row with the same `group`, such as typing in one field, are undone together. */
    change: (next: T, group?: string) =>
      setHistory((old) => {
        if (Object.is(old.present, next)) return old;
        const joins = group !== undefined && group === old.group;
        return { past: joins ? old.past : [...old.past, old.present], present: next, future: [], group };
      }),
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
