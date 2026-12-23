import { act, renderHook, waitFor } from "@testing-library/react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { describe, expect, it, vi } from "vitest";

import { matchNumber, stepMatch, useTextSearch } from "./useTextSearch";

const at = (start: number) => ({ start, end: start + 1 });
const PAGES = [[], [at(1), at(5)], [], [at(2)]];

function fakeDocument(texts: string[]) {
  const getPage = vi.fn(async (number: number) => ({
    getTextContent: async () => ({ items: [{ type: "beginMarkedContent" }, { str: texts[number - 1], hasEOL: false }] }),
  }));
  return { document: { numPages: texts.length, getPage } as unknown as PDFDocumentProxy, getPage };
}

describe("stepping through matches", () => {
  it("crosses pages without matches and goes round", () => {
    expect(stepMatch(PAGES, { page: 1, index: 0 }, 1)).toEqual({ page: 1, index: 1 });
    expect(stepMatch(PAGES, { page: 1, index: 1 }, 1)).toEqual({ page: 3, index: 0 });
    expect(stepMatch(PAGES, { page: 3, index: 0 }, 1)).toEqual({ page: 1, index: 0 });
    expect(stepMatch(PAGES, { page: 1, index: 0 }, -1)).toEqual({ page: 3, index: 0 });
  });

  it("stays on the only match", () => {
    expect(stepMatch([[at(0)]], { page: 0, index: 0 }, 1)).toEqual({ page: 0, index: 0 });
  });

  it("counts through the whole document", () => {
    expect(matchNumber(PAGES, { page: 3, index: 0 })).toBe(3);
  });
});

describe("useTextSearch", () => {
  const texts = ["Hợp đồng", "phụ lục", "hợp đồng và HỢP ĐỒNG"];

  it("starts at the page on the screen and counts every match", async () => {
    const { document } = fakeDocument(texts);
    const { result } = renderHook(() => useTextSearch(document, 1));
    act(() => result.current.setQuery("hop dong"));
    await waitFor(() => expect(result.current.total).toBe(3));
    expect(result.current.active).toEqual({ page: 2, index: 0 });
    expect(result.current.number).toBe(2);
    act(() => result.current.previous());
    expect(result.current.number).toBe(1);
  });

  it("goes back to the start when nothing follows", async () => {
    const { document } = fakeDocument(["một", "hai"]);
    const { result } = renderHook(() => useTextSearch(document, 1));
    act(() => result.current.setQuery("mot"));
    await waitFor(() => expect(result.current.active).toEqual({ page: 0, index: 0 }));
  });

  it("reads each page once, whatever is searched next", async () => {
    const { document, getPage } = fakeDocument(texts);
    const { result } = renderHook(() => useTextSearch(document, 0));
    act(() => result.current.setQuery("hop"));
    await waitFor(() => expect(result.current.total).toBe(3));
    act(() => result.current.setOptions({ matchCase: true, matchMarks: true }));
    act(() => result.current.setQuery("Hợp"));
    await waitFor(() => expect(result.current.total).toBe(1));
    expect(getPage).toHaveBeenCalledTimes(3);
  });

  it("tells a file without text from a text without matches", async () => {
    const { document: scanned } = fakeDocument(["", " "]);
    const scan = renderHook(() => useTextSearch(scanned, 0));
    act(() => scan.result.current.setQuery("a"));
    await waitFor(() => expect(scan.result.current.hasNoText).toBe(true));

    const { document } = fakeDocument(["chữ"]);
    const other = renderHook(() => useTextSearch(document, 0));
    act(() => other.result.current.setQuery("zzz"));
    await waitFor(() => expect(other.result.current.scanned).toBeNull());
    expect(other.result.current.hasNoText).toBe(false);
    expect(other.result.current.total).toBe(0);
  });
});
