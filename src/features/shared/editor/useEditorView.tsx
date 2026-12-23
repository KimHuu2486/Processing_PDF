import { useState } from "react";

import type { EditorLayoutProps } from "../../../ui/layouts/EditorLayout";
import { PageThumbnails } from "../PageThumbnails";
import { usePageSize } from "../usePageSize";
import { usePdfDocument } from "../usePdfDocument";
import { clamp } from "./boxMath";

const A4 = { width: 595.28, height: 841.89 };
const ZOOM_STEP = 25;

/** Which page of a document an editor screen shows, and how large. */
export function useEditorView(source: { file: File; pageCount: number } | null, onPageChange?: () => void) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const preview = usePdfDocument(source?.file ?? null);
  const size = usePageSize(preview.document, page) ?? A4;
  const count = source?.pageCount ?? 1;
  const show = (next: number) => {
    const target = clamp(next, 1, count);
    if (target === page) return;
    setPage(target);
    onPageChange?.();
  };
  const layout: Pick<EditorLayoutProps, "page" | "zoom" | "thumbnails"> = {
    page: { current: page, count, onChange: show },
    zoom: {
      percent: zoom,
      onZoomIn: () => setZoom((old) => Math.min(300, old + ZOOM_STEP)),
      onZoomOut: () => setZoom((old) => Math.max(50, old - ZOOM_STEP)),
    },
    thumbnails: <PageThumbnails document={preview.document} pageCount={count} current={page} onSelect={show} />,
  };
  return {
    page,
    pageIndex: page - 1,
    /** Of the page on screen, as displayed, in points. */
    size,
    preview,
    setPage: show,
    layout,
    reset() {
      setPage(1);
      setZoom(100);
    },
  };
}

export type EditorView = ReturnType<typeof useEditorView>;
