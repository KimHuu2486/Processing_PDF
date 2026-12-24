import { PDFDict, PDFName, type PDFObject, type PDFPage, PDFRef, PDFStream } from "@cantoo/pdf-lib";
import type { PDFPageProxy } from "pdfjs-dist";

import type { InputFile } from "../platform/job";
import { loadPdf } from "./document";
import { annotationsOf } from "./flattenAnnotations";
import { visibleBox } from "./pageFrame";
import { resolve } from "./pageResources";
import { withPdfReader } from "./render";

/** In points from the top left of the displayed page. */
export interface DisplayedBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CoveredText {
  /** What lies under each box, in the order of the boxes. Includes invisible text. */
  readonly covered: readonly string[];
  /** The visible rest of the page. */
  readonly rest: string;
}

/** Parts of a letter below and above its baseline, as shares of the text size. */
const [DESCENT, ASCENT] = [0.35, 1.05];

const overlaps = (box: DisplayedBox, left: number, top: number, right: number, bottom: number) =>
  left < box.x + box.width && right > box.x && top < box.y + box.height && bottom > box.y;

/**
 * Splits the text of a page by what the boxes cover. The place of single
 * letters is an estimate, so whole words and one more letter on each side count
 * as covered. This only serves to find repetitions, never to decide what is removed.
 */
export async function readCoveredText(page: PDFPageProxy, boxes: readonly DisplayedBox[]): Promise<CoveredText> {
  const { width, height } = page.getViewport({ scale: 1 });
  const { covered, rest } = await splitText(page, boxes, { x: 0, y: 0, width, height });
  return { covered, rest };
}

/** How far around a page hidden text is looked for, in points. */
const MARGIN = 1_000_000;

export interface UnseenText {
  /** Beyond the edges of the page. */
  readonly outside: string;
  /** What the drawings of each annotation say, in the order of the page, shown or not. */
  readonly annotations: readonly string[];
}

/** Every drawing of an annotation, such as those of a pressed button. */
function appearancesOf(page: PDFPage, annotation: PDFDict): PDFRef[] {
  const { context } = page.doc;
  const refs: PDFRef[] = [];
  const pending: (PDFObject | undefined)[] = [annotation.get(PDFName.of("AP"))];
  for (let value = pending.pop(); value; value = pending.pop()) {
    const object = resolve(context, value);
    if (object instanceof PDFDict && refs.length < 100) pending.push(...object.values());
    else if (object instanceof PDFStream && value instanceof PDFRef) {
      object.dict.set(PDFName.of("Type"), PDFName.of("XObject"));
      object.dict.set(PDFName.of("Subtype"), PDFName.of("Form"));
      refs.push(value);
    }
  }
  return refs;
}

/**
 * The text of each page that it does not show as its content. PDF.js leaves such
 * text out, so this reads a copy with larger pages and a page for each annotation.
 */
export async function readUnseenText(file: InputFile, indices: readonly number[], signal: AbortSignal): Promise<Map<number, UnseenText>> {
  const copy = await loadPdf(file);
  const total = copy.getPageCount();
  /** Pages to read for each annotation of each page. */
  const added = new Map<number, number[][]>();
  for (const index of indices) {
    const page = copy.getPage(index);
    added.set(index, annotationsOf(page).map(({ dict }) => appearancesOf(page, dict).map((ref) => {
      const extra = copy.addPage([100, 100]);
      const inherited = page.node.getInheritableAttribute(PDFName.of("Resources"));
      const own = resolve(copy.context, ref) as PDFStream;
      if (inherited && !own.dict.has(PDFName.of("Resources"))) own.dict.set(PDFName.of("Resources"), inherited);
      extra.node.set(PDFName.of("Resources"), copy.context.obj({ XObject: { A: ref } }));
      extra.node.set(PDFName.of("Contents"), copy.context.register(copy.context.stream("/A Do")));
      extra.node.set(PDFName.of("MediaBox"), copy.context.obj([-MARGIN, -MARGIN, MARGIN, MARGIN]));
      return copy.getPageCount() - 1;
    })));
  }
  const sizes = indices.map((index) => {
    const page = copy.getPage(index);
    const { x, y, width, height } = visibleBox(page);
    const box = copy.context.obj([x - MARGIN, y - MARGIN, x + width + MARGIN, y + height + MARGIN]);
    for (const key of ["MediaBox", "CropBox"]) page.node.set(PDFName.of(key), box);
    page.node.set(PDFName.of("Rotate"), copy.context.obj(0));
    page.node.delete(PDFName.of("UserUnit"));
    return { x: MARGIN, y: MARGIN, width, height };
  });
  const bytes = await copy.save({ addDefaultPage: false, updateFieldAppearances: false });
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
  return withPdfReader({ ...file, blob }, async (reader) => {
    const texts = new Map<number, UnseenText>();
    const everything = { x: 0, y: 0, width: 2 * MARGIN, height: 2 * MARGIN };
    for (const [position, index] of indices.entries()) {
      signal.throwIfAborted();
      const { outside } = await reader.withPage(index, (page) => splitText(page, [], sizes[position]));
      const annotations: string[] = [];
      for (const extras of added.get(index) ?? []) {
        let text = "";
        for (const extra of extras) if (extra >= total) text += `${(await reader.withPage(extra, (page) => splitText(page, [], everything))).rest}\n`;
        annotations.push(text);
      }
      texts.set(index, { outside, annotations });
    }
    return texts;
  });
}

async function splitText(page: PDFPageProxy, boxes: readonly DisplayedBox[], visible: DisplayedBox) {
  const { transform: view } = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent({ includeMarkedContent: false });
  const covered = boxes.map(() => "");
  /** Where the last text under each box ended. */
  const ends: ([number, number] | undefined)[] = boxes.map(() => undefined);
  let rest = "";
  let outside = "";
  for (const item of items) {
    if (!("str" in item)) continue;
    const { str, hasEOL, height, width, transform } = item;
    const characters = [...str];
    const [a, b, c, d, e, f] = transform as number[];
    const point = (along: number, up: number) => {
      const [scaleX, scaleY] = [Math.hypot(a, b) || 1, Math.hypot(c, d) || 1];
      const [x, y] = [e + (a / scaleX) * along + (c / scaleY) * up, f + (b / scaleX) * along + (d / scaleY) * up];
      return [view[0] * x + view[2] * y + view[4], view[1] * x + view[3] * y + view[5]] as [number, number];
    };
    const size = Math.hypot(c, d) || height;
    const boundsOf = (from: number, to: number) => {
      // Vertical text has no width; its height runs down from the origin.
      const corners = width > 0
        ? [point(from * width, -DESCENT * size), point(from * width, ASCENT * size), point(to * width, -DESCENT * size), point(to * width, ASCENT * size)]
        : [point(-size, -height), point(size, -height), point(-size, size), point(size, size)];
      const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
    };
    const step = 1 / Math.max(1, characters.length);
    const isShown = characters.map((_, index) => overlaps(visible, ...boundsOf(index * step, (index + 1) * step)));
    const isCovered = characters.map(() => false);
    boxes.forEach((box, position) => {
      const hit = characters.map((_, index) => overlaps(box, ...boundsOf((index - 1) * step, (index + 2) * step)));
      if (width > 0 ? !overlaps(box, ...boundsOf(0, 1)) : !hit.includes(true)) return;
      let start = 0;
      let part = "";
      // Extend to whole words.
      for (let index = 0; index <= characters.length; index += 1) {
        if (index < characters.length && /\S/.test(characters[index])) continue;
        if (hit.slice(start, index).includes(true)) {
          part += `${characters.slice(start, index).join("")} `;
          isCovered.fill(true, start, index);
        }
        start = index + 1;
      }
      const [end, origin] = [ends[position], point(0, 0)];
      if (!str.trim()) {
        if (/\S$/.test(covered[position])) covered[position] += " ";
        return;
      }
      if (!part) return;
      // Writers often place the parts of one word separately, and PDF.js does not
      // report every new line. Text further away starts a new piece, or else
      // neither of the two would be found elsewhere.
      if (end && Math.hypot(origin[0] - end[0], origin[1] - end[1]) > size && /\S$/.test(covered[position])) {
        covered[position] += "\n";
      }
      covered[position] += characters.at(-1) === " " ? part : part.trimEnd();
      ends[position] = point(width, 0);
    });
    characters.forEach((character, index) => {
      if (isCovered[index]) return;
      if (isShown[index]) rest += character;
      else outside += character;
    });
    if (hasEOL) {
      rest += "\n";
      outside += "\n";
      boxes.forEach((_, position) => {
        if (covered[position]) covered[position] += "\n";
      });
    }
  }
  return { covered, rest, outside };
}
