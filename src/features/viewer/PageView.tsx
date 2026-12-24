import { TextLayer, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist";
import { memo, useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { useI18n } from "../../platform/i18n";
import { drawPage, MAX_DETAIL_PIXELS, MAX_PAGE_PIXELS, releaseCanvas } from "./drawPage";
import type { ViewerMessages } from "./messages";
import { itemRanges, joinItems, textPieces, type TextMatch } from "./textSearch";
import { readLinks, type PageLink } from "./viewerDocument";
import { CSS_UNITS, detailRegion, drawRatio, type Box, type Region } from "./viewLayout";

/** Drawn beyond the edges of the window, so that short scrolls stay sharp. */
const DETAIL_MARGIN = 160;

export interface PageViewProps {
  document: PDFDocumentProxy;
  /** Zero-based. */
  index: number;
  box: Box;
  scale: number;
  rotation: number;
  /** Zoom and window once they stopped changing: what the page is drawn for. */
  settled: { scale: number; window: Box };
  /** False for a page that is only here because its text is selected. */
  isNear: boolean;
  matches: readonly TextMatch[] | undefined;
  /** Position in `matches`, or -1. */
  activeMatch: number;
  onActiveShown: (index: number, area: Region) => void;
  onLink: (link: PageLink) => void;
}

interface ShownText {
  readonly pieces: readonly HTMLElement[];
  readonly starts: readonly number[];
  readonly text: string;
}

export const PageView = memo(function PageView({
  document,
  index,
  box,
  scale,
  rotation,
  settled,
  isNear,
  matches,
  activeMatch,
  onActiveShown,
  onLink,
}: PageViewProps) {
  const { t } = useI18n<ViewerMessages>();
  const root = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const textRoot = useRef<HTMLDivElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [shownText, setShownText] = useState<ShownText | null>(null);
  const [links, setLinks] = useState<{ rotation: number; items: readonly PageLink[] }>({ rotation, items: [] });

  useEffect(() => {
    let isCurrent = true;
    let loaded: PDFPageProxy | undefined;
    document.getPage(index + 1).then(
      (next) => {
        loaded = next;
        if (isCurrent) setPage(next);
        else next.cleanup();
      },
      () => isCurrent && setFailed(true),
    );
    return () => {
      isCurrent = false;
      loaded?.cleanup();
    };
  }, [document, index]);

  // The page on the screen at its last settled zoom.
  const factor = settled.scale / scale;
  const width = Math.round(box.width * factor);
  const height = Math.round(box.height * factor);

  useEffect(() => {
    const holder = paper.current;
    if (!page || !isNear || !holder) return;
    const drawing = drawPage(page, { size: { width, height }, rotation, maxPixels: MAX_PAGE_PIXELS });
    let isCurrent = true;
    drawing.canvas.then(
      (canvas) => {
        if (!isCurrent) return releaseCanvas(canvas);
        // The old drawing stays, stretched, until the new one is ready.
        holder.querySelectorAll("canvas").forEach(releaseCanvas);
        canvas.className = "size-full";
        canvas.dataset.rotation = String(rotation);
        holder.replaceChildren(canvas);
      },
      () => isCurrent && setFailed(true),
    );
    return () => {
      isCurrent = false;
      drawing.cancel();
    };
  }, [page, isNear, width, height, rotation]);

  // A drawing for another rotation has the wrong shape, and one far from the window costs memory.
  useEffect(() => {
    const holder = paper.current;
    return () => {
      holder?.querySelectorAll("canvas").forEach(releaseCanvas);
      holder?.replaceChildren();
    };
  }, [isNear, rotation]);

  const isCoarse = drawRatio({ width, height }, window.devicePixelRatio || 1, MAX_PAGE_PIXELS) < (window.devicePixelRatio || 1) * 0.99;
  const region = isCoarse && isNear && factor === 1 ? detailRegion(box, settled.window, DETAIL_MARGIN) : null;
  const regionKey = region && [region.x, region.y, region.width, region.height].map(Math.round).join(" ");

  useEffect(() => {
    const holder = detail.current;
    if (!page || !regionKey || !holder) return;
    const [x, y, regionWidth, regionHeight] = regionKey.split(" ").map(Number);
    const part = { x, y, width: regionWidth, height: regionHeight };
    const drawing = drawPage(page, { size: { width, height }, rotation, region: part, maxPixels: MAX_DETAIL_PIXELS });
    let isCurrent = true;
    drawing.canvas.then(
      (canvas) => {
        if (!isCurrent) return releaseCanvas(canvas);
        holder.querySelectorAll("canvas").forEach(releaseCanvas);
        Object.assign(canvas.style, {
          position: "absolute",
          left: `${(100 * x) / width}%`,
          top: `${(100 * y) / height}%`,
          width: `${(100 * regionWidth) / width}%`,
          height: `${(100 * regionHeight) / height}%`,
        });
        holder.replaceChildren(canvas);
      },
      // The coarse drawing below stays.
      () => undefined,
    );
    return () => {
      isCurrent = false;
      drawing.cancel();
    };
  }, [page, regionKey, width, height, rotation]);

  // After a zoom the sharp part would cover the wrong place.
  useEffect(() => {
    const holder = detail.current;
    return () => {
      holder?.querySelectorAll("canvas").forEach(releaseCanvas);
      holder?.replaceChildren();
    };
  }, [regionKey === null, width, height, rotation]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const container = textRoot.current;
    if (!page || !container) return;
    let layer: TextLayer | undefined;
    let isCurrent = true;
    void (async () => {
      const content = await page.getTextContent();
      if (!isCurrent) return;
      container.replaceChildren();
      layer = new TextLayer({
        textContentSource: content,
        container,
        viewport: page.getViewport({ scale: CSS_UNITS, rotation: page.rotate + rotation }),
      });
      await layer.render();
      if (!isCurrent) return;
      const end = window.document.createElement("div");
      end.className = "viewer-text-end";
      container.append(end);
      setShownText({ pieces: layer.textDivs, ...joinItems(textPieces(content.items)) });
    })().catch(() => undefined); // The page is still shown; only its text cannot be selected.
    return () => {
      isCurrent = false;
      layer?.cancel();
      setShownText(null);
    };
  }, [page, rotation]);

  useEffect(() => {
    if (!page) return;
    let isCurrent = true;
    readLinks(page, rotation).then(
      (items) => isCurrent && setLinks({ rotation, items }),
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [page, rotation]);

  const announceActive = useEffectEvent((area: Region) => onActiveShown(index, area));
  useEffect(() => {
    const holder = marks.current;
    const area = root.current?.getBoundingClientRect();
    if (!holder || !area) return;
    holder.replaceChildren();
    if (!shownText || !matches || area.width === 0) return;
    const range = window.document.createRange();
    matches.forEach((match, position) => {
      const isActive = position === activeMatch;
      itemRanges(match, shownText.starts, shownText.text).forEach(({ item, start, end }, part) => {
        const node = shownText.pieces[item]?.firstChild;
        if (!node) return;
        range.setStart(node, start);
        range.setEnd(node, end);
        const { left, top, width, height } = range.getBoundingClientRect();
        const mark = window.document.createElement("div");
        mark.className = isActive ? "viewer-match is-active" : "viewer-match";
        const x = (left - area.left) / area.width;
        const y = (top - area.top) / area.height;
        mark.style.left = `${100 * x}%`;
        mark.style.top = `${100 * y}%`;
        mark.style.width = `${(100 * width) / area.width}%`;
        mark.style.height = `${(100 * height) / area.height}%`;
        holder.append(mark);
        if (isActive && part === 0) announceActive({ x, y, width: width / area.width, height: height / area.height });
      });
    });
  }, [shownText, matches, activeMatch]);

  const setSelecting = (event: PointerEvent, isSelecting: boolean) =>
    event.currentTarget.classList.toggle("is-selecting", isSelecting);

  return (
    <div
      ref={root}
      role="group"
      aria-label={t("viewer.page", { page: index + 1 })}
      data-page={index}
      className="absolute overflow-hidden bg-white shadow-[0_0_0_1px_var(--border)]"
      style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
    >
      <div ref={paper} aria-hidden="true" className="absolute inset-0" />
      <div ref={detail} aria-hidden="true" className="absolute inset-0" />
      {failed && (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-[#4c4f55]">
          {t("core.preview.page-failed")}
        </p>
      )}
      <div ref={marks} aria-hidden="true" className="absolute inset-0" />
      <div
        ref={textRoot}
        className="viewer-text"
        style={{ "--total-scale-factor": scale * CSS_UNITS * (page?.userUnit ?? 1) } as CSSProperties}
        onPointerDown={(event) => setSelecting(event, true)}
        onPointerUp={(event) => setSelecting(event, false)}
        onPointerCancel={(event) => setSelecting(event, false)}
      />
      {links.rotation === rotation &&
        links.items.map((link) => (
          <button
            key={link.id}
            type="button"
            role="link"
            aria-label={
              link.kind === "web" ? t("viewer.link.web", { address: link.address }) : t("viewer.link.page")
            }
            title={link.kind === "web" ? link.address : undefined}
            onClick={() => onLink(link)}
            className="absolute z-2 cursor-pointer rounded-sm hover:bg-[#1f5fbf]/15 focus-visible:outline-[#1f5fbf]"
            style={{
              left: `${100 * link.area.x}%`,
              top: `${100 * link.area.y}%`,
              width: `${100 * link.area.width}%`,
              height: `${100 * link.area.height}%`,
            }}
          />
        ))}
    </div>
  );
});
