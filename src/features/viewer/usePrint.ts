import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";

import { preparePrint, type PrintSheet } from "./printPages";

type PrintState = { readonly kind: "idle" | "failed" } | { readonly kind: "preparing"; readonly page: number };

/** Prints the pages themselves instead of the screen. */
export function usePrint(document: PDFDocumentProxy) {
  const [state, setState] = useState<PrintState>({ kind: "idle" });
  const work = useRef<{ controller: AbortController; sheet?: PrintSheet } | null>(null);

  function stop() {
    work.current?.controller.abort();
    work.current?.sheet?.remove();
    work.current = null;
  }
  useEffect(() => stop, []);

  async function print() {
    stop();
    const mine: NonNullable<typeof work.current> = { controller: new AbortController() };
    work.current = mine;
    setState({ kind: "preparing", page: 1 });
    try {
      mine.sheet = await preparePrint(document, (page) => setState({ kind: "preparing", page }), mine.controller.signal);
    } catch {
      if (work.current === mine) setState({ kind: "failed" });
      return;
    }
    setState({ kind: "idle" });
    // Phones return from print() while the sheet is still in use, so it goes when printing ends.
    window.addEventListener("afterprint", () => work.current === mine && stop(), { once: true });
    window.print();
  }

  return {
    state,
    /** Some phone browsers cannot print a page. */
    isAvailable: typeof window.print === "function",
    print: () => void print(),
    cancel: () => {
      stop();
      setState({ kind: "idle" });
    },
  };
}

export type Printing = ReturnType<typeof usePrint>;
