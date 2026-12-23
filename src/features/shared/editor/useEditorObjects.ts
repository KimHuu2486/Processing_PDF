import { useState } from "react";

import { useHistory } from "../useHistory";
import type { Box } from "./boxMath";

/** Something the user put on a page. */
export interface EditorObject {
  readonly id: string;
  readonly pageIndex: number;
  readonly box: Box;
}

/** Also for a union: the fields of any of its members. */
type Patch<T> = T extends unknown ? Partial<Omit<T, "id">> : never;

const NONE: readonly never[] = [];

/** The first page on which two states differ. */
function changedPage(from: readonly EditorObject[], to: readonly EditorObject[]): number | null {
  const isMissing = (list: readonly EditorObject[]) => {
    const known = new Set(list);
    return (object: EditorObject) => !known.has(object);
  };
  return (to.find(isMissing(from)) ?? from.find(isMissing(to)))?.pageIndex ?? null;
}

/** The objects of an editor screen: which there are, which one is selected, undo and redo. */
export function useEditorObjects<T extends EditorObject>() {
  const history = useHistory<readonly T[]>(NONE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const objects = history.present;

  const go = (step: () => void, target: readonly T[] | undefined): number | null => {
    if (!target) return null;
    step();
    if (!target.some(({ id }) => id === selectedId)) setSelectedId(null);
    return changedPage(objects, target);
  };

  return {
    objects,
    selected: objects.find(({ id }) => id === selectedId) ?? null,
    select: setSelectedId,
    /** Selects the last of the new objects. */
    add(added: readonly T[]) {
      if (added.length === 0) return;
      history.change([...objects, ...added]);
      setSelectedId(added[added.length - 1].id);
    },
    /** Changes in a row with the same `group` are undone together. */
    change(id: string, patch: Patch<T>, group?: string) {
      history.change(objects.map((object) => (object.id === id ? { ...object, ...patch } : object)), group);
    },
    /** For changes that several objects share, such as the name of a group. */
    changeAll(update: (object: T) => T, group?: string) {
      history.change(objects.map(update), group);
    },
    remove(id: string) {
      history.change(objects.filter((object) => object.id !== id));
      if (id === selectedId) setSelectedId(null);
    },
    clear() {
      if (objects.length > 0) history.change(NONE);
      setSelectedId(null);
    },
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    /** Both return the index of the page that changed, which the screen should show. */
    undo: () => go(history.undo, history.previous),
    redo: () => go(history.redo, history.next),
    /** Starts anew, with what the document has already. That cannot be undone. */
    reset(existing: readonly T[] = NONE) {
      history.reset(existing);
      setSelectedId(null);
    },
  };
}

export type EditorObjects<T extends EditorObject> = ReturnType<typeof useEditorObjects<T>>;
