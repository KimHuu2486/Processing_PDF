import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

import { isSafeLink, MAX_BOOKMARK_DEPTH } from "../../pdf/bookmarkTree";
import { JobError } from "../../platform/errors";
import { coreMessage } from "../../platform/messages";
import { loadPdfDocument, type AskPassword } from "../shared/pdfDocuments";
import type { Region, Size } from "./viewLayout";

export interface OpenedPdf {
  readonly file: File;
  readonly pageCount: number;
  readonly document: PDFDocumentProxy;
  close(): Promise<void>;
}

/** Where a link inside the document leads, as the file says it. */
export type LinkTarget = { readonly dest: string | readonly unknown[] } | { readonly action: string };
/** Zero-based page and the share of its height, or null for its top. */
export interface Place {
  readonly page: number;
  readonly y: number | null;
}
export type PageLink = { readonly id: string; /** Shares of the page. */ readonly area: Region } & (
  | { readonly kind: "web"; readonly address: string }
  | { readonly kind: "page"; readonly target: LinkTarget }
);
export interface OutlineEntry {
  readonly title: string;
  readonly target: LinkTarget | null;
  readonly address: string | null;
  readonly isOpen: boolean;
  readonly children: readonly OutlineEntry[];
}

const PAGE_ACTIONS = new Set(["FirstPage", "PrevPage", "NextPage", "LastPage"]);

export async function openViewerFile(file: File, signal: AbortSignal, askPassword: AskPassword): Promise<OpenedPdf> {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
    throw new JobError("unsupported-file", { message: coreMessage("core.input.not-pdf") });
  }
  const { document, close } = await loadPdfDocument(file, signal, { askPassword, isTolerant: true });
  return { file, pageCount: document.numPages, document, close };
}

/** Sizes in points of the pages from `first` to `last`, turned as the file says. */
export function readPageSizes(document: PDFDocumentProxy, first: number, last: number): Promise<Size[]> {
  return Promise.all(
    Array.from({ length: last - first + 1 }, async (_, index) => {
      const { width, height } = (await document.getPage(first + index)).getViewport({ scale: 1 });
      return { width, height };
    }),
  );
}

/** Only addresses that PDF.js accepts and that cannot run anything. */
const safeAddress = (url: unknown): string | null => (typeof url === "string" && isSafeLink(url) ? url : null);

function targetOf({ dest, action }: { dest?: unknown; action?: unknown }): LinkTarget | null {
  if (typeof dest === "string" || Array.isArray(dest)) return { dest };
  return typeof action === "string" && PAGE_ACTIONS.has(action) ? { action } : null;
}

const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** The links of a page that is shown turned by `rotation`. */
export async function readLinks(page: PDFPageProxy, rotation: number): Promise<PageLink[]> {
  const viewport = page.getViewport({ scale: 1, rotation: page.rotate + rotation });
  const annotations: Record<string, unknown>[] = await page.getAnnotations();
  return annotations.flatMap((annotation): PageLink[] => {
    if (annotation.subtype !== "Link") return [];
    const [left, bottom, right, top] = annotation.rect as number[];
    const [x1, y1] = viewport.convertToViewportPoint(left, bottom);
    const [x2, y2] = viewport.convertToViewportPoint(right, top);
    const place = {
      id: String(annotation.id),
      area: {
        x: round(Math.min(x1, x2) / viewport.width),
        y: round(Math.min(y1, y2) / viewport.height),
        width: round(Math.abs(x2 - x1) / viewport.width),
        height: round(Math.abs(y2 - y1) / viewport.height),
      },
    };
    const address = safeAddress(annotation.url);
    if (address) return [{ ...place, kind: "web", address }];
    const target = targetOf(annotation);
    return target ? [{ ...place, kind: "page", target }] : [];
  });
}

/** The entry of an explicit destination that holds the distance from the bottom of the page. */
const TOP_AT: Readonly<Record<string, number>> = { XYZ: 3, FitH: 2, FitBH: 2, FitR: 5 };

/** Null when the target does not exist. `current` is the zero-based page the user is on. */
export async function resolveTarget(document: PDFDocumentProxy, target: LinkTarget, current: number): Promise<Place | null> {
  const last = document.numPages - 1;
  if ("action" in target) {
    const pages: Record<string, number> = { FirstPage: 0, PrevPage: current - 1, NextPage: current + 1, LastPage: last };
    return { page: Math.min(last, Math.max(0, pages[target.action] ?? current)), y: null };
  }
  try {
    const dest = typeof target.dest === "string" ? await document.getDestination(target.dest) : target.dest;
    if (!Array.isArray(dest)) return null;
    const [ref, view] = dest as [unknown, { name?: string } | undefined];
    const page = typeof ref === "number" ? ref : await document.getPageIndex(ref as Parameters<PDFDocumentProxy["getPageIndex"]>[0]);
    if (!Number.isInteger(page) || page < 0 || page > last) return null;
    const top: unknown = dest[TOP_AT[view?.name ?? ""] ?? -1];
    if (typeof top !== "number") return { page, y: null };
    const viewport = (await document.getPage(page + 1)).getViewport({ scale: 1 });
    // On a page that lies on its side, the distance from the bottom is not a height on the screen.
    if (viewport.rotation % 180 !== 0) return { page, y: null };
    const [, y] = viewport.convertToViewportPoint(viewport.viewBox[0], top);
    return { page, y: Math.min(1, Math.max(0, round(y / viewport.height))) };
  } catch {
    return null;
  }
}

type RawOutline = NonNullable<Awaited<ReturnType<PDFDocumentProxy["getOutline"]>>>;

export async function readOutline(document: PDFDocumentProxy): Promise<OutlineEntry[]> {
  const convert = (items: RawOutline, depth: number): OutlineEntry[] =>
    depth > MAX_BOOKMARK_DEPTH
      ? []
      : items.map((item) => ({
          title: item.title.trim(),
          target: targetOf(item),
          address: safeAddress(item.url),
          isOpen: (item.count ?? 0) > 0,
          children: convert(item.items, depth + 1),
        }));
  return convert((await document.getOutline()) ?? [], 1);
}

/** Where a spot of the page goes when the view is turned clockwise. */
export function turnShare({ x, y }: { x: number; y: number }, rotation: number): { x: number; y: number } {
  if (rotation === 90) return { x: round(1 - y), y: x };
  if (rotation === 180) return { x: round(1 - x), y: round(1 - y) };
  if (rotation === 270) return { x: y, y: round(1 - x) };
  return { x, y };
}
