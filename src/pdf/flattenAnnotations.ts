import { PDFArray, PDFDict, PDFName, PDFNumber, type PDFObject, type PDFPage, PDFRef } from "@cantoo/pdf-lib";

import { matrixOperator, ownResources, wrapContent } from "./pageContent";
import { appearanceMatrix, currentAppearance } from "./pageForms";
import { resolve } from "./pageResources";
import { nameText } from "./streams";

const name = (value: string) => PDFName.of(value);
const ANNOTS = name("Annots");
const X_OBJECT = name("XObject");
const HIDDEN = 2;
const NO_VIEW = 32;

export interface PageAnnotation {
  readonly dict: PDFDict;
  /** As listed by the page. */
  readonly item: PDFObject;
  /** Such as "Widget" for a form field. */
  readonly kind: string;
}

export function annotationsOf(page: PDFPage): PageAnnotation[] {
  const { context } = page.doc;
  const list = resolve(context, page.node.get(ANNOTS));
  return (list instanceof PDFArray ? list.asArray() : []).flatMap((item) => {
    const dict = resolve(context, item);
    return dict instanceof PDFDict ? [{ dict, item, kind: nameText(resolve(context, dict.get(name("Subtype")))) ?? "" }] : [];
  });
}

/** Leaves only the annotations that pass the test. */
export function keepAnnotations(page: PDFPage, test: (annotation: PageAnnotation) => boolean): void {
  const kept = annotationsOf(page).filter(test);
  if (kept.length === 0) page.node.delete(ANNOTS);
  else page.node.set(ANNOTS, page.doc.context.obj(kept.map(({ item }) => item)));
}

export function isHidden({ doc }: PDFPage, { dict }: Pick<PageAnnotation, "dict">): boolean {
  const flags = resolve(doc.context, dict.get(name("F")));
  return flags instanceof PDFNumber && (flags.asNumber() & (HIDDEN | NO_VIEW)) !== 0;
}

export interface FlattenResult {
  readonly drawn: number;
  /** Visible annotations that store no drawing. They were removed without a trace on the page. */
  readonly undrawn: readonly PageAnnotation[];
}

/**
 * Draws the chosen annotations on the page as viewers show them and removes
 * them. Hidden ones are removed without being drawn.
 */
export function flattenAnnotations(page: PDFPage, choose: (annotation: PageAnnotation) => boolean): FlattenResult {
  const { doc } = page;
  const { context } = doc;
  const chosen = annotationsOf(page).filter(choose);
  if (chosen.length === 0) return { drawn: 0, undrawn: [] };
  const undrawn: PageAnnotation[] = [];
  const drawings: { ref: PDFRef; operator: string }[] = [];
  for (const annotation of chosen) {
    if (isHidden(page, annotation) || annotation.kind === "Popup") continue;
    const appearance = currentAppearance(doc, annotation.dict);
    if (!appearance) {
      undrawn.push(annotation);
      continue;
    }
    const matrix = appearanceMatrix(doc, annotation.dict, appearance.stream);
    if (!matrix) continue;
    // Some writers leave these out, since the place implies them.
    appearance.stream.dict.set(name("Type"), X_OBJECT);
    appearance.stream.dict.set(name("Subtype"), name("Form"));
    drawings.push({ ref: appearance.ref, operator: matrixOperator(matrix) });
  }
  if (drawings.length > 0) {
    const resources = ownResources(page);
    const existing = resolve(context, resources.get(X_OBJECT));
    const objects = existing instanceof PDFDict ? existing : context.obj({});
    resources.set(X_OBJECT, objects);
    const commands = drawings.map(({ ref, operator }) => {
      const key = objects.uniqueKey("Flat");
      objects.set(key, ref);
      return `q ${operator} ${key.toString()} Do Q`;
    });
    // The page's own content is closed first, so its scale and clipping do not apply.
    wrapContent(page, "", "");
    const contents = page.node.get(name("Contents"));
    const drawing = context.register(context.stream(`${commands.join("\n")}\n`));
    if (contents instanceof PDFArray) contents.push(drawing);
    else page.node.set(name("Contents"), context.obj([drawing]));
  }
  const removed = new Set(chosen.map(({ dict }) => dict));
  // The window of a removed note has nothing left to show.
  keepAnnotations(page, ({ dict, kind }) => {
    if (removed.has(dict)) return false;
    const parent = kind === "Popup" ? resolve(context, dict.get(name("Parent"))) : undefined;
    return !(parent instanceof PDFDict && removed.has(parent));
  });
  return { drawn: drawings.length, undrawn };
}
