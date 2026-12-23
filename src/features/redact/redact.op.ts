import { PDFDocument, PDFName, PDFNumber, type PDFPage } from "@cantoo/pdf-lib";

import { hasAttachments } from "../../pdf/attachments";
import { readBookmarks, someBookmark, writeBookmarks } from "../../pdf/bookmarks";
import type { Bookmark } from "../../pdf/bookmarkTree";
import { formatPages } from "../../pdf/copyWarnings";
import { type CoveredText, type DisplayedBox, readCoveredText, readOutsideText } from "../../pdf/coveredText";
import { loadPdf, savePdf } from "../../pdf/document";
import { boxesOverlap, drawnObjects, type PageDrawing } from "../../pdf/drawnObjects";
import { annotationsOf, flattenAnnotations, keepAnnotations } from "../../pdf/flattenAnnotations";
import type { PdfBox } from "../../pdf/geometry";
import { alternativeTexts, blankTexts, fieldTexts, textsIn } from "../../pdf/hiddenText";
import { clearDetails } from "../../pdf/metadata";
import { copySelectedPages } from "../../pdf/pageCopy";
import { frameOf, transformBox } from "../../pdf/pageFrame";
import { resolve } from "../../pdf/pageResources";
import { pruneObjects } from "../../pdf/pruneObjects";
import { type RemovedText, removedText } from "../../pdf/quotedText";
import { addImagePage, type PageImage, renderCovered } from "../../pdf/rasterPage";
import { type PageSize, POINTS_PER_INCH, withPdfReader } from "../../pdf/render";
import { validatePageIndices } from "../../pdf/validation";
import type { OperationContext } from "../../platform/job";
import { coreMessage, type Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { checkRedaction } from "./checkRedaction";
import { areaError, message, REDACT_DPI, type RedactArea, redactOperation } from "./operation";

/** Annotations that carry files, media or programs of their own. */
const PAYLOAD_KINDS = new Set(["FileAttachment", "RichMedia", "3D", "Movie", "Sound", "Screen", "Widget"]);
/** Entries of a kept page that a reader does not need to show it. */
const EXTRA_PAGE_KEYS = ["Metadata", "PieceInfo", "Thumb", "LastModified", "AA", "AF", "PresSteps", "VP", "Dur", "Trans", "Tabs", "OutputIntents"];

/** From displayed points to the coordinates of the page's content. */
function toPageBox(page: PDFPage, { x, y, width, height }: DisplayedBox): PdfBox {
  const unit = resolve(page.doc.context, page.node.get(PDFName.of("UserUnit")));
  const scale = unit instanceof PDFNumber && unit.asNumber() > 0 ? unit.asNumber() : 1;
  const frame = frameOf(page);
  return transformBox(frame.toPdf, {
    x: x / scale, y: frame.height - (y + height) / scale, width: width / scale, height: height / scale,
  });
}

function groupAreas(areas: readonly RedactArea[], sizes: readonly PageSize[]): Map<number, DisplayedBox[]> {
  const boxes = new Map<number, DisplayedBox[]>();
  for (const area of areas) {
    const { width, height } = sizes[area.pageIndex];
    if (!boxesOverlap(area, { x: 0, y: 0, width, height })) throw areaError(area.pageIndex);
    boxes.set(area.pageIndex, [...(boxes.get(area.pageIndex) ?? []), area]);
  }
  return boxes;
}

/** Everything written under the marks: page text, notes and the values of fields. */
function collectRemoved(document: PDFDocument, boxes: ReadonlyMap<number, DisplayedBox[]>, texts: readonly CoveredText[]) {
  const found: string[] = [];
  const withoutText: number[] = [];
  for (const [index, pageBoxes] of boxes) {
    const page = document.getPage(index);
    const areas = pageBoxes.map((box) => toPageBox(page, box));
    const extra = annotationsOf(page).flatMap(({ dict, kind }) => {
      const rect = dict.lookup(PDFName.of("Rect"));
      const numbers = rect && "asArray" in rect ? (rect as { asArray(): unknown[] }).asArray().map((value) => (value instanceof PDFNumber ? value.asNumber() : NaN)) : [];
      const [x1, y1, x2, y2] = numbers;
      if (numbers.length !== 4 || numbers.some(Number.isNaN)) return [];
      const box = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
      if (!areas.some((area) => boxesOverlap(area, box))) return [];
      return kind === "Widget" ? fieldTexts(document, dict) : kind === "Link" ? [] : textsIn(document, dict);
    });
    found.push(...extra);
    if (texts[index].covered.some((text) => !text.trim()) && extra.every((text) => !text.trim())) withoutText.push(index);
    for (const text of texts[index].covered) found.push(text, ...text.split("\n"));
  }
  return { removed: removedText(found), withoutText };
}

const sameData = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((value, index) => value === b[index]);

/**
 * Pages without marks that still hold content of a marked page out of sight:
 * tools that split sheets or crop pages leave the whole original behind.
 */
function findCarriers(
  document: PDFDocument,
  boxes: ReadonlyMap<number, DisplayedBox[]>,
  outside: ReadonlyMap<number, string>,
  removed: RemovedText,
): Set<number> {
  const carriers = new Set<number>();
  const drawings = new Map<number, PageDrawing>();
  const drawingOf = (index: number) => {
    const drawing = drawings.get(index) ?? drawnObjects(document.getPage(index));
    drawings.set(index, drawing);
    return drawing;
  };
  const marked = [...boxes].map(([index, pageBoxes]) => {
    const areas = pageBoxes.map((box) => toPageBox(document.getPage(index), box));
    const { contents, objects } = drawingOf(index);
    const touched = [...objects].filter(([, { boxes: places }]) =>
      places.some((place) => !place || areas.some((area) => boxesOverlap(area, place))));
    return { contents, touched: touched.map(([stream]) => stream) };
  });
  const touched = marked.flatMap((page) => page.touched);
  for (let index = 0; index < document.getPageCount(); index += 1) {
    if (boxes.has(index)) continue;
    const { contents, objects } = drawingOf(index);
    const sharesContent = marked.some((page) => [...page.contents].some((stream) => contents.has(stream)));
    const hidesObject = [...objects].some(([stream, { isPartlyHidden }]) =>
      isPartlyHidden && touched.some((other) => other === stream || sameData(other.getContents(), stream.getContents())));
    const hidesText =
      removed.isQuotedIn(outside.get(index) ?? "") || alternativeTexts(document, document.getPage(index)).some((text) => removed.isQuotedIn(text));
    if (sharesContent || hidesObject || hidesText) carriers.add(index);
  }
  return carriers;
}

/** Keeps the children of a bookmark that is left out. */
function filterBookmarks(bookmarks: readonly Bookmark[], keep: (bookmark: Bookmark) => boolean): Bookmark[] {
  return bookmarks.flatMap((bookmark) => {
    const children = filterBookmarks(bookmark.children, keep);
    return keep(bookmark) ? [{ ...bookmark, children }] : children;
  });
}

interface Losses {
  readonly notes: Set<number>;
  readonly fields: Set<number>;
  readonly undrawn: Set<number>;
}

/** Removes what a kept page does not need, and notes that mention the removed content. */
function cleanPage(page: PDFPage, index: number, removed: RemovedText, losses: Losses): void {
  const { undrawn, drawn } = flattenAnnotations(page, ({ kind }) => kind === "Widget");
  if (drawn > 0) losses.fields.add(index);
  if (undrawn.length > 0) losses.undrawn.add(index);
  keepAnnotations(page, ({ dict, kind }) => {
    if (PAYLOAD_KINDS.has(kind)) return false;
    if (!textsIn(page.doc, dict).some((text) => removed.isQuotedIn(text))) return true;
    losses.notes.add(index);
    return false;
  });
  EXTRA_PAGE_KEYS.forEach((key) => page.node.delete(PDFName.of(key)));
}

/** A new document from the kept pages and the images, in the order of the source. */
async function assemble(source: PDFDocument, images: ReadonlyMap<number, PageImage>) {
  const target = await PDFDocument.create({ updateMetadata: false });
  const kept = source.getPageIndices().filter((index) => !images.has(index));
  const { pages, warnings } = await copySelectedPages(source, kept, target);
  for (const index of source.getPageIndices()) {
    const image = images.get(index);
    if (image) await addImagePage(target, image);
    else target.addPage(pages[kept.indexOf(index)]);
  }
  return { target, warnings };
}

export default defineOperation(
  redactOperation,
  async ({ file, areas, dpi = REDACT_DPI.default, outputName }, context: OperationContext) => {
    context.progress({ phase: "loading", fraction: null });
    const source = await loadPdf(file);
    const total = source.getPageCount();
    validatePageIndices(areas.map(({ pageIndex }) => pageIndex), total);
    const scale = dpi / POINTS_PER_INCH;

    const { boxes, texts, removed, withoutText, images, linked, target, copyWarnings } = await withPdfReader(file, async (reader) => {
      const report = (key: "redact.reading" | "redact.progress", page: number, count: number, from: number, to: number) =>
        context.progress({ phase: "processing", fraction: from + ((to - from) * page) / count, message: message(key, { page, total: count }) });
      const sizes: PageSize[] = [];
      for (let index = 0; index < total; index += 1) sizes.push(await reader.pageSize(index));
      const boxes = groupAreas(areas, sizes);
      const texts: CoveredText[] = [];
      for (let index = 0; index < total; index += 1) {
        context.signal.throwIfAborted();
        texts.push(await reader.withPage(index, (page) => readCoveredText(page, boxes.get(index) ?? [])));
        report("redact.reading", index + 1, total, 0, 0.3);
      }
      const { removed, withoutText } = collectRemoved(source, boxes, texts);
      const unmarked = source.getPageIndices().filter((index) => !boxes.has(index));
      const outside = removed.isEmpty ? new Map<number, string>() : await readOutsideText(file, unmarked, context.signal);
      const linked = findCarriers(source, boxes, outside, removed);

      const images = new Map<number, PageImage>();
      const addImages = async (indices: readonly number[]) => {
        for (const [position, index] of indices.entries()) {
          context.signal.throwIfAborted();
          images.set(index, await renderCovered(reader, index, boxes.get(index) ?? [], scale));
          report("redact.progress", position + 1, indices.length, 0.3, 0.8);
        }
      };
      await addImages([...boxes.keys(), ...linked].sort((a, b) => a - b));
      for (;;) {
        const { target, warnings } = await assemble(source, images);
        // Such a page may still hold content of the others, so it cannot be kept as it is.
        const unclear = [...new Set(warnings.filter(({ code }) => code === "unused-resources-kept").map(({ pageIndex }) => pageIndex))];
        if (unclear.length === 0) return { boxes, texts, removed, withoutText, images, linked, target, copyWarnings: warnings };
        unclear.forEach((index) => linked.add(index));
        await addImages(unclear);
      }
    });

    const losses: Losses = { notes: new Set(), fields: new Set(), undrawn: new Set() };
    target.getPages().forEach((page, index) => {
      if (!images.has(index)) cleanPage(page, index, removed, losses);
    });
    const allBookmarks = readBookmarks(source);
    const keepBookmark = ({ title, uri = "", pageIndex }: Bookmark) =>
      !removed.isQuotedIn(title) && !removed.isQuotedIn(uri) && !(pageIndex !== null && withoutText.includes(pageIndex));
    const bookmarks = filterBookmarks(allBookmarks, keepBookmark);
    writeBookmarks(target, bookmarks);
    await clearDetails(target);
    blankTexts(target, (text) => removed.isQuotedIn(text));
    await pruneObjects(target);

    const { files } = await savePdf(target, outputName, context);
    const checked = new Map([...images].map(([index, image]) => [index, { boxes: boxes.get(index) ?? [], scale: image.scale }]));
    await checkRedaction({ ...files[0], id: file.id }, { pageCount: total, images: checked, removed }, context);

    const warnings: Message[] = [];
    const warnPages = (key: Parameters<typeof message>[0], indices: Iterable<number>) => {
      const pages = [...indices].map((index) => index + 1);
      if (pages.length > 0) warnings.push(message(key, { pages: formatPages(pages) }));
    };
    warnPages("redact.warning.images", boxes.keys());
    warnPages("redact.warning.linked-pages", linked);
    warnPages("redact.warning.resolution", [...images].filter(([, image]) => image.scale < scale).map(([index]) => index));
    warnPages("redact.warning.repeated", texts.flatMap(({ rest }, index) => (removed.isRepeatedIn(rest) ? [index] : [])));
    warnPages("redact.warning.no-text", withoutText);
    if (someBookmark(allBookmarks, (bookmark) => !keepBookmark(bookmark))) warnings.push(message("redact.warning.bookmarks"));
    warnPages("redact.warning.notes", losses.notes);
    if (hasAttachments(source, "everywhere")) warnings.push(message("redact.warning.attachments"));
    warnPages("redact.warning.fields", losses.fields);
    warnPages("redact.warning.undrawn-fields", losses.undrawn);
    if (removed.isQuotedIn(outputName.replace(/\.pdf$/i, ""))) warnings.push(message("redact.warning.file-name"));
    warnPages("redact.warning.links", copyWarnings.filter(({ code }) => code === "link-target-removed").map(({ pageIndex }) => pageIndex));
    if (source.catalog.has(PDFName.of("OCProperties"))) warnings.push(coreMessage("core.copy.layers-removed"));
    return { files, warnings };
  },
);
