import { PDFDict, type PDFDocument, PDFName, type PDFPage, PDFRef } from "@cantoo/pdf-lib";

import { annotationsOf, keepAnnotations, type PageAnnotation } from "./flattenAnnotations";
import { displayedToPage, pageToDisplayed } from "./pageFrame";
import { resolve } from "./pageResources";
import { pruneObjects } from "./pruneObjects";

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface FoundAnnotation extends PageAnnotation {
  /** Page and position in its list, both from zero. Holds as long as the file is the same. */
  readonly id: string;
  readonly pageIndex: number;
  readonly page: PDFPage;
}

export function documentAnnotations(document: PDFDocument): FoundAnnotation[] {
  return document.getPages().flatMap((page, pageIndex) =>
    annotationsOf(page).map((annotation, position) => ({ ...annotation, id: `${pageIndex}:${position}`, pageIndex, page })));
}

/** The id that PDF.js gives an annotation, or null for one that is stored inside the list of its page. */
export const canvasIdOf = ({ item }: PageAnnotation): string | null =>
  item instanceof PDFRef ? `${item.objectNumber}R${item.generationNumber || ""}` : null;

/** Takes annotations and their pop-up windows out of the document, with what only they use. */
export async function removeAnnotations(document: PDFDocument, removed: readonly FoundAnnotation[]): Promise<void> {
  if (removed.length === 0) return;
  const { context } = document;
  const dicts = new Set(removed.map(({ dict }) => dict));
  for (const page of new Set(removed.map((annotation) => annotation.page))) {
    const refs: PDFRef[] = [];
    keepAnnotations(page, ({ dict, item, kind }) => {
      const parent = kind === "Popup" ? resolve(context, dict.get(PDFName.of("Parent"))) : undefined;
      const isRemoved = dicts.has(dict) || (parent instanceof PDFDict && dicts.has(parent));
      if (isRemoved && item instanceof PDFRef) refs.push(item);
      return !isRemoved;
    });
    // The outline for screen readers can still refer to them, which must not keep their content.
    for (const ref of refs) context.delete(ref);
  }
  await pruneObjects(document);
}

/** From points from the top left of the displayed page to the coordinates of its content. */
export function pointToPage(page: PDFPage, { x, y }: Point): Point {
  const box = displayedToPage(page, { x, y, width: 0, height: 0 });
  return { x: box.x, y: box.y };
}

export function pointToDisplayed(page: PDFPage, { x, y }: Point): Point {
  const box = pageToDisplayed(page, { x, y, width: 0, height: 0 });
  return { x: box.x, y: box.y };
}
