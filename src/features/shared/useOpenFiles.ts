import { useState } from "react";

import { moveItem } from "./moveItem";
import { useFileAdmission } from "./useFileAdmission";

export interface OpenedFile {
  readonly file: File;
  /** Unknown for a file that is not a PDF, or that does not open here. */
  readonly pageCount?: number;
}

export type OpenFile<T extends OpenedFile = OpenedFile> = T & { readonly id: string; readonly name: string };

export interface OpenFilesOptions<T extends OpenedFile> {
  kind: "pdf" | "other";
  parse: (file: File, signal: AbortSignal) => Promise<T>;
  /** Runs when the first file changes. */
  onSource?: (source: T) => void;
}

/**
 * The files of a tool whose settings suit any number of them. `source` is the first file, which
 * previews show.
 */
export function useOpenFiles<T extends OpenedFile>({ kind, parse, onSource }: OpenFilesOptions<T>) {
  const [items, setItems] = useState<readonly OpenFile<T>[]>([]);

  function show(next: readonly OpenFile<T>[]) {
    setItems(next);
    if (next[0] && next[0] !== items[0]) onSource?.(next[0]);
  }
  const admission = useFileAdmission<T>({
    kind,
    parse,
    existing: items,
    onAccepted: (opened) =>
      show([...items, ...opened.map((item) => ({ ...item, id: crypto.randomUUID(), name: item.file.name }))]),
  });
  const source: OpenFile<T> | null = items[0] ?? null;

  return {
    items,
    source,
    isSeveral: items.length > 1,
    /** Undefined for several files, whose pages have nothing in common. */
    pageCount: items.length > 1 ? undefined : source?.pageCount,
    admission,
    move: (from: number, to: number) => show(moveItem(items, from, to)),
    remove: (id: string) => show(items.filter((item) => item.id !== id)),
    close() {
      admission.reset();
      setItems([]);
    },
  };
}

export type OpenFiles<T extends OpenedFile = OpenedFile> = ReturnType<typeof useOpenFiles<T>>;
