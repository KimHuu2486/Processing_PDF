import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderUi } from "../../../test/renderUi";
import { EditorStage } from "./EditorStage";
import { useEditorView } from "./useEditorView";

vi.mock("../pdfPreview", () => ({ PdfPageCanvas: () => <canvas />, LazyPdfPageCanvas: () => <canvas /> }));
vi.mock("../usePdfDocument", () => {
  const getPage = async (page: number) => ({ getViewport: () => ({ width: 100 * page, height: 200 }) });
  const document = { getPage };
  return { usePdfDocument: (file: File | null) => ({ document: file && document, loading: false, error: null }) };
});

const file = new File(["x"], "a.pdf");

describe("useEditorView", () => {
  it("knows the size of the page on screen and keeps the page and the zoom in their limits", async () => {
    const { result } = renderHook(() => useEditorView({ file, pageCount: 2 }));
    await waitFor(() => expect(result.current.size).toEqual({ width: 100, height: 200 }));
    act(() => result.current.setPage(5));
    expect(result.current.page).toBe(2);
    await waitFor(() => expect(result.current.size.width).toBe(200));
    for (let press = 0; press < 9; press += 1) act(() => result.current.layout.zoom.onZoomIn());
    expect(result.current.layout.zoom.percent).toBe(300);
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ page: 1, layout: { zoom: { percent: 100 } } });
  });
});

describe("EditorStage", () => {
  it("gives what lies on the page the proportions of the page", async () => {
    function Screen() {
      return <EditorStage view={useEditorView({ file, pageCount: 1 })}>on the page</EditorStage>;
    }
    renderUi(<Screen />);
    const frame = screen.getByText("on the page");
    await waitFor(() => expect(frame.style.aspectRatio).toMatch(/^0\.5\b/));
  });
});
