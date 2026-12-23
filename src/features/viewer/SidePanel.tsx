import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";

import { useI18n } from "../../platform/i18n";
import { Segmented } from "../../ui/primitives/Segmented";
import { PageThumbnails } from "../shared/PageThumbnails";
import type { ViewerMessages } from "./messages";
import { Outline } from "./Outline";
import type { OutlineEntry } from "./viewerDocument";

export interface SidePanelProps {
  document: PDFDocumentProxy;
  /** Null until the bookmarks are read. */
  outline: readonly OutlineEntry[] | null;
  /** From 1. */
  page: number;
  onPage: (page: number) => void;
  onBookmark: (entry: OutlineEntry) => void;
}

/** Page thumbnails and bookmarks: a panel beside the document, or a sheet on narrow screens. */
export function SidePanel({ document, outline, page, onPage, onBookmark }: SidePanelProps) {
  const { t } = useI18n<ViewerMessages>();
  const [tab, setTab] = useState<"pages" | "bookmarks">("pages");
  const pages = useRef<HTMLDivElement>(null);
  useEffect(() => {
    pages.current?.querySelector("[aria-current]")?.scrollIntoView?.({ block: "nearest" });
  }, [page, tab]);
  return (
    <div className="grid gap-4">
      <Segmented
        label={t("viewer.panel.show")}
        value={tab}
        onChange={setTab}
        options={[
          { id: "pages", label: t("viewer.pages") },
          { id: "bookmarks", label: t("viewer.bookmarks") },
        ]}
      />
      {tab === "pages" ? (
        <div ref={pages} className="p-1 lg:mx-auto lg:w-32">
          <PageThumbnails document={document} pageCount={document.numPages} current={page} onSelect={onPage} />
        </div>
      ) : outline?.length === 0 ? (
        <p className="text-text-2">{t("viewer.bookmarks.none")}</p>
      ) : (
        <div className="-mx-2">
          <Outline entries={outline ?? []} onSelect={onBookmark} />
        </div>
      )}
    </div>
  );
}
