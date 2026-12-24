import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, type PDFPage, PDFStream } from "@cantoo/pdf-lib";

import { hasAttachments } from "../../pdf/attachments";
import { readBookmarks, someBookmark, writeBookmarks } from "../../pdf/bookmarks";
import type { Bookmark } from "../../pdf/bookmarkTree";
import { cleanFonts } from "../../pdf/cleanFonts";
import { formatPages } from "../../pdf/copyWarnings";
import { type CoveredText, type DisplayedBox, readCoveredText, readUnseenText, type UnseenText } from "../../pdf/coveredText";
import { loadPdf, savePdf } from "../../pdf/document";
import { boxesOverlap, drawnObjects, type PageDrawing } from "../../pdf/drawnObjects";
import { annotationsOf, flattenAnnotations, keepAnnotations } from "../../pdf/flattenAnnotations";
import { blankTexts, fieldTexts, textsIn, unseenContent } from "../../pdf/hiddenText";
import { clearDetails } from "../../pdf/metadata";
import { copySelectedPages } from "../../pdf/pageCopy";
import { displayedToPage } from "../../pdf/pageFrame";
import { resolve } from "../../pdf/pageResources";
import { pruneObjects } from "../../pdf/pruneObjects";
import { type RemovedText, removedText } from "../../pdf/quotedText";
import { addImagePage, type PageImage, renderCovered } from "../../pdf/rasterPage";
import { type PageSize, POINTS_PER_INCH, withPdfReader } from "../../pdf/render";
import { nameText } from "../../pdf/streams";
import { validatePageIndices } from "../../pdf/validation";
import type { InputFile, OperationContext } from "../../platform/job";
import { coreMessage, type Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { checkRedaction, holdsRemoved } from "./checkRedaction";
import { findChangedPages } from "./comparePages";
import { areaError, message, REDACT_DPI, type RedactArea, redactOperation } from "./operation";

/** Annotations that carry files, media or programs of their own. */
const PAYLOAD_KINDS = new Set(["FileAttachment", "RichMedia", "3D", "Movie", "Sound", "Screen", "Widget"]);
/** Entries of a kept page that a reader does not need to show it. */
const EXTRA_PAGE_KEYS = ["Metadata", "PieceInfo", "Thumb", "LastModified", "AA", "AF", "PresSteps", "VP", "Dur", "Trans", "Tabs", "OutputIntents"];

function groupAreas(areas: readonly RedactArea[], sizes: readonly PageSize[]): Map<number, DisplayedBox[]> {
  const boxes = new Map<number, DisplayedBox[]>();
  for (const area of areas) {
    const { width, height } = sizes[area.pageIndex];
    if (!boxesOverlap(area, { x: 0, y: 0, width, height })) throw areaError(area.pageIndex);
    boxes.set(area.pageIndex, [...(boxes.get(area.pageIndex) ?? []), area]);
  }
  return boxes;
}

/** Characters without a meaning of their own, as fonts with a missing or false table give them. */
const UNREADABLE = /[\p{Co}\p{Cn}\p{Cc}\ufffd]/u;
function isUnreadable(text: string): boolean {
  const letters = [...text.replace(/\s+/g, "")];
  const unknown = letters.filter((letter) => UNREADABLE.test(letter)).length;
  // A single one is a bullet or an icon.
  return letters.length === 0 || (unknown > 1 && 2 * unknown >= letters.length) || unknown === letters.length;
}

/** Everything written under the marks: page text, notes and the values of fields. */
function collectRemoved(document: PDFDocument, boxes: ReadonlyMap<number, DisplayedBox[]>, texts: readonly CoveredText[]) {
  const found: string[] = [];
  const withoutText: number[] = [];
  for (const [index, pageBoxes] of boxes) {
    const page = document.getPage(index);
    const areas = pageBoxes.map((box) => displayedToPage(page, box));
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
    if (texts[index].covered.some((text) => isUnreadable(text)) && extra.every((text) => !text.trim())) withoutText.push(index);
    for (const text of texts[index].covered) found.push(text, ...text.split("\n"));
  }
  return { removed: removedText(found), withoutText };
}

/** Shapes of letters that several scanned pages can share. */
function sharedShapes(document: PDFDocument, image: PDFStream): PDFStream | undefined {
  const { context } = document;
  const parameters = resolve(context, image.dict.get(PDFName.of("DecodeParms")));
  for (const item of parameters instanceof PDFArray ? parameters.asArray() : [parameters]) {
    const dict = resolve(context, item);
    const shapes = dict instanceof PDFDict ? resolve(context, dict.get(PDFName.of("JBIG2Globals"))) : undefined;
    if (shapes instanceof PDFStream) return shapes;
  }
  return undefined;
}

const isImage = (document: PDFDocument, stream: PDFStream) => nameText(resolve(document.context, stream.dict.get(PDFName.of("Subtype")))) === "Image";

const sameData = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((value, index) => value === b[index]);

/**
 * Pages without marks that still hold content of a marked page. Carriers have it
 * out of sight: tools that split sheets or crop pages leave the whole original
 * behind. Others show a picture that a mark touches.
 */
function findCarriers(document: PDFDocument, boxes: ReadonlyMap<number, DisplayedBox[]>, unseen: ReadonlyMap<number, UnseenText>, removed: RemovedText) {
  const carriers = new Set<number>();
  const repeating = new Set<number>();
  const drawings = new Map<number, PageDrawing>();
  const drawingOf = (index: number) => {
    const drawing = drawings.get(index) ?? drawnObjects(document.getPage(index));
    drawings.set(index, drawing);
    return drawing;
  };
  const marked = [...boxes].map(([index, pageBoxes]) => {
    const areas = pageBoxes.map((box) => displayedToPage(document.getPage(index), box));
    const { contents, objects } = drawingOf(index);
    const touched = [...objects].filter(([, { boxes: places }]) =>
      places.some((place) => !place || areas.some((area) => boxesOverlap(area, place))));
    return { contents, touched: touched.map(([stream]) => stream) };
  });
  const touched = marked.flatMap((page) => page.touched);
  const shapes = touched.flatMap((stream) => sharedShapes(document, stream) ?? []);
  const isSame = (a: PDFStream, b: PDFStream) => a === b || sameData(a.getContents(), b.getContents());
  for (let index = 0; index < document.getPageCount(); index += 1) {
    if (boxes.has(index)) continue;
    const { contents, objects } = drawingOf(index);
    const sharesContent = marked.some((page) => [...page.contents].some((stream) => contents.has(stream)));
    const shared = [...objects].filter(([stream]) => touched.some((other) => isSame(other, stream)));
    const sharesShapes = [...objects.keys()].some((stream) => {
      const own = sharedShapes(document, stream);
      return own !== undefined && shapes.some((other) => isSame(other, own));
    });
    if (sharesContent || sharesShapes || shared.some(([, { isPartlyHidden }]) => isPartlyHidden) || removed.isQuotedIn(unseen.get(index)?.outside ?? "")) {
      carriers.add(index);
    } else if (shared.some(([stream]) => isImage(document, stream))) repeating.add(index);
  }
  return { carriers, repeating };
}

/** Takes out notes that mention removed content, also in a drawing that is not shown. Returns their pages. */
function removeNotes(document: PDFDocument, unseen: ReadonlyMap<number, UnseenText>, removed: RemovedText): Set<number> {
  const pages = new Set<number>();
  for (const [index, { annotations }] of unseen) {
    const page = document.getPage(index);
    let position = -1;
    keepAnnotations(page, ({ dict, kind }) => {
      position += 1;
      // Fields become part of the page if they are visible, and disappear if not.
      if (PAYLOAD_KINDS.has(kind)) return true;
      if (![annotations[position] ?? "", ...textsIn(document, dict)].some((text) => removed.isMentionedIn(text))) return true;
      pages.add(index);
      return false;
    });
  }
  return pages;
}

/** Keeps the children of a bookmark that is left out. */
function filterBookmarks(bookmarks: readonly Bookmark[], keep: (bookmark: Bookmark) => boolean): Bookmark[] {
  return bookmarks.flatMap((bookmark) => {
    const children = filterBookmarks(bookmark.children, keep);
    return keep(bookmark) ? [{ ...bookmark, children }] : children;
  });
}

interface Losses {
  readonly fields: Set<number>;
  readonly undrawn: Set<number>;
}

/** Removes what a kept page does not need. */
function cleanPage(page: PDFPage, index: number, losses: Losses): void {
  const { undrawn, drawn } = flattenAnnotations(page, ({ kind }) => kind === "Widget");
  if (drawn > 0) losses.fields.add(index);
  if (undrawn.length > 0) losses.undrawn.add(index);
  keepAnnotations(page, ({ kind }) => !PAYLOAD_KINDS.has(kind));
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
    const hasFiles = hasAttachments(source, "everywhere");

    const { boxes, texts, shown, removed, withoutText, images, linked, repeating, notes, losses, target, copyWarnings } = await withPdfReader(file, async (reader) => {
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
      const isSearchable = !removed.isEmpty || removed.hasShort;
      const unseen = isSearchable ? await readUnseenText(file, unmarked, context.signal) : new Map<number, UnseenText>();
      const notes = removeNotes(source, unseen, removed);
      const { carriers: linked, repeating } = findCarriers(source, boxes, unseen, removed);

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
        const losses: Losses = { fields: new Set(), undrawn: new Set() };
        const kept = source.getPageIndices().filter((index) => !images.has(index));
        kept.forEach((index) => cleanPage(target.getPage(index), index, losses));
        // Such a page may still hold content of the others, so it cannot be kept as it is.
        const unclear = new Set(warnings.filter(({ code }) => code === "unused-resources-kept").map(({ pageIndex }) => pageIndex));
        for (const index of kept) if (holdsRemoved(unseenContent(target, target.getPage(index)), removed)) unclear.add(index);
        const { unsafe, rewritten } = cleanFonts(target, kept);
        unsafe.forEach((index) => unclear.add(index));
        let shown = new Map<number, string>();
        if (unclear.size === 0 && kept.length > 0) {
          const bytes = await target.save({ addDefaultPage: false, updateFieldAppearances: false });
          const draft: InputFile = { ...file, blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }) };
          const isComparable = (index: number) => !losses.fields.has(index) && !losses.undrawn.has(index) && !notes.has(index);
          const compared = await findChangedPages(
            file, draft, { texts: texts.map(({ rest }) => rest), kept, withFields: losses.fields, fonts: rewritten }, isComparable, context.signal,
          );
          compared.changed.forEach((index) => unclear.add(index));
          shown = compared.texts;
        }
        if (unclear.size === 0) {
          return { boxes, texts, shown, removed, withoutText, images, linked, repeating, notes, losses, target, copyWarnings: warnings };
        }
        unclear.forEach((index) => linked.add(index));
        await addImages([...unclear]);
      }
    });

    const allBookmarks = readBookmarks(source);
    const keepBookmark = ({ title, uri = "", pageIndex }: Bookmark) =>
      !removed.isMentionedIn(title) && !removed.isMentionedIn(uri) && !(pageIndex !== null && withoutText.includes(pageIndex));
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
    // Kept pages also show what their form fields hold, and images what their notes say.
    const drawnNotes = new Set([...notes].filter((index) => images.has(index)));
    warnPages("redact.warning.repeated", texts.flatMap(({ rest }, index) => (removed.isRepeatedIn(shown.get(index) ?? rest) || drawnNotes.has(index) ? [index] : [])));
    warnPages("redact.warning.same-picture", [...repeating].filter((index) => !images.has(index)));
    warnPages("redact.warning.no-text", withoutText);
    if (someBookmark(allBookmarks, (bookmark) => !keepBookmark(bookmark))) warnings.push(message("redact.warning.bookmarks"));
    if (someBookmark(bookmarks, ({ title }) => removed.isSimilarTo(title))) warnings.push(message("redact.warning.similar-bookmarks"));
    if (removed.hasShort) warnings.push(message("redact.warning.short-text"));
    warnPages("redact.warning.notes", [...notes].filter((index) => !drawnNotes.has(index)));
    if (hasFiles) warnings.push(message("redact.warning.attachments"));
    warnPages("redact.warning.fields", losses.fields);
    warnPages("redact.warning.undrawn-fields", losses.undrawn);
    if (removed.isMentionedIn(outputName.replace(/\.pdf$/i, ""))) warnings.push(message("redact.warning.file-name"));
    warnPages("redact.warning.links", copyWarnings.filter(({ code }) => code === "link-target-removed").map(({ pageIndex }) => pageIndex));
    if (source.catalog.has(PDFName.of("OCProperties"))) warnings.push(coreMessage("core.copy.layers-removed"));
    return { files, warnings };
  },
);
