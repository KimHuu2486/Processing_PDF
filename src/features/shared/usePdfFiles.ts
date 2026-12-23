import { useState } from "react";

import { selectPdf, type SelectedPdf } from "./pdfInput";
import { useFileAdmission } from "./useFileAdmission";

export type OpenPdf = SelectedPdf & { readonly id: string; readonly name: string };

/**
 * The files of a tool whose settings suit any number of them. `source` is the first file, which
 * previews show. `onSource` runs when it changes.
 */
export function usePdfFiles(onSource?: (source: SelectedPdf) => void) {
  const [items, setItems] = useState<readonly OpenPdf[]>([]);

  function show(next: readonly OpenPdf[]) {
    setItems(next);
    if (next[0] && next[0] !== items[0]) onSource?.(next[0]);
  }
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    existing: items,
    onAccepted: (opened) =>
      show([...items, ...opened.map((item) => ({ ...item, id: crypto.randomUUID(), name: item.file.name }))]),
  });
  const source: OpenPdf | null = items[0] ?? null;

  return {
    items,
    source,
    isSeveral: items.length > 1,
    /** Undefined for several files, whose pages have nothing in common. */
    pageCount: items.length > 1 ? undefined : source?.pageCount,
    admission,
    remove: (id: string) => show(items.filter((item) => item.id !== id)),
    close() {
      admission.reset();
      setItems([]);
    },
  };
}

export type PdfFiles = ReturnType<typeof usePdfFiles>;
