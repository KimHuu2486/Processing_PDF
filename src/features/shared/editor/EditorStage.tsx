import type { ReactNode } from "react";

import { useI18n } from "../../../platform/i18n";
import { useElementSize } from "../../../ui/lib/useElementSize";
import { StatusLine } from "../../../ui/primitives/StatusLine";
import { PdfPageCanvas } from "../pdfPreview";
import type { EditorView } from "./useEditorView";

/** Page width at 100%, unless the screen is narrower. */
const PAGE_WIDTH = 620;
/** Keeps handles at the edge of a page inside the canvas. */
const PADDING = 24;

export interface EditorStageProps {
  view: EditorView;
  /** Lies on top of the page and shares its proportions. */
  children: ReactNode;
  /** Passed on to the picture of the page. */
  hiddenAnnotations?: string;
}

/** The page in the middle of an editor screen. */
export function EditorStage({ view: { page, size, preview, layout }, children, hiddenAnnotations }: EditorStageProps) {
  const { text } = useI18n();
  const [measure, space] = useElementSize();
  const width = Math.floor((Math.min(space.width - 2 * PADDING, PAGE_WIDTH) * layout.zoom.percent) / 100);
  return (
    <>
      {/* Measures the visible width, which zooming must not change. */}
      <div ref={measure} className="h-0" />
      <div className="flex min-h-full w-full" style={{ minWidth: width + 2 * PADDING, paddingBlock: PADDING }}>
        {preview.error ? (
          <StatusLine tone="error" text={text(preview.error)} className="m-4 self-start" />
        ) : (
          <div
            className="relative m-auto shrink-0 bg-white ring-1 ring-border"
            style={{ width, aspectRatio: size.width / size.height }}
          >
            {preview.document && (
              <PdfPageCanvas document={preview.document} pageNumber={page} maxWidth={width} className="size-full! shadow-none" hiddenAnnotations={hiddenAnnotations} />
            )}
            {children}
          </div>
        )}
      </div>
    </>
  );
}
