import {
  PDFArray, PDFDict, type PDFDocument, PDFHexString, PDFName, PDFNumber, type PDFObject, type PDFPage, PDFString,
} from "@cantoo/pdf-lib";

import { documentAnnotations, type FoundAnnotation, pointToPage } from "./annotationEdits";
import { decodeText, encodeUri } from "./bookmarks";
import { isSafeLink } from "./bookmarkTree";
import { readNameTree } from "./nameTree";
import { displayedToPage, frameOf, type pageToDisplayed } from "./pageFrame";
import { resolve } from "./pageResources";

export type LinkTarget =
  /** A web address, or an e-mail address after `mailto:`. */
  | { readonly kind: "url"; readonly url: string }
  /** Zero-based. */
  | { readonly kind: "page"; readonly pageIndex: number };

type Box = Parameters<typeof pageToDisplayed>[1];

export interface DocumentLink {
  readonly annotation: FoundAnnotation;
  /** Null for a link that does something else, such as opening another file or running a script. */
  readonly target: LinkTarget | null;
}

const name = (value: string) => PDFName.of(value);

export function readLinks(document: PDFDocument): DocumentLink[] {
  const { context, catalog } = document;
  const get = (value: PDFObject | undefined) => resolve(context, value);
  const dict = (value: PDFObject | undefined) => {
    const object = get(value);
    return object instanceof PDFDict ? object : undefined;
  };
  const pages = new Map<PDFObject, number>(document.getPages().map((page, index) => [page.node, index]));
  let named: Map<string, PDFObject> | undefined;
  const lookupNamed = (key: PDFString | PDFHexString) => {
    named ??= new Map(
      readNameTree(context, dict(catalog.get(name("Names")))?.get(name("Dests")))
        .reverse()
        .map((entry) => [entry.key.asBytes().join(), entry.value]),
    );
    return named.get(key.asBytes().join());
  };
  const pageOf = (value: PDFObject | undefined): LinkTarget | null => {
    let destination = get(value);
    if (destination instanceof PDFName) destination = get(dict(catalog.get(name("Dests")))?.get(destination));
    else if (destination instanceof PDFString || destination instanceof PDFHexString) destination = get(lookupNamed(destination));
    if (destination instanceof PDFDict) destination = get(destination.get(name("D")));
    if (!(destination instanceof PDFArray) || destination.size() === 0) return null;
    const page = get(destination.get(0));
    const pageIndex = page instanceof PDFNumber ? page.asNumber() : page && pages.get(page);
    return pageIndex !== undefined && document.getPageIndices().includes(pageIndex) ? { kind: "page", pageIndex } : null;
  };
  const targetOf = (link: PDFDict): LinkTarget | null => {
    if (link.has(name("Dest"))) return pageOf(link.get(name("Dest")));
    const action = dict(link.get(name("A")));
    const kind = get(action?.get(name("S")));
    if (kind === name("GoTo")) return pageOf(action?.get(name("D")));
    const url = kind === name("URI") ? decodeText(get(action?.get(name("URI")))) : undefined;
    return url !== undefined && isSafeLink(url) ? { kind: "url", url } : null;
  };
  return documentAnnotations(document)
    .filter(({ kind }) => kind === "Link")
    .map((annotation) => ({ annotation, target: targetOf(annotation.dict) }));
}

function setTarget(document: PDFDocument, link: PDFDict, target: LinkTarget): void {
  for (const key of ["A", "Dest", "PA"]) link.delete(name(key));
  if (target.kind === "url") {
    link.set(name("A"), document.context.obj({ S: "URI", URI: PDFString.of(encodeUri(target.url)) }));
    return;
  }
  const page = document.getPage(target.pageIndex);
  // The top of the page as displayed, at the zoom that the reader has chosen.
  const { x, y } = pointToPage(page, { x: 0, y: 0 });
  const isTurned = frameOf(page).rotation % 180 !== 0;
  link.set(name("Dest"), document.context.obj([page.ref, "XYZ", isTurned ? x : null, isTurned ? null : y, null]));
}

const rectOf = (page: PDFPage, box: Box) => {
  const { x, y, width, height } = displayedToPage(page, box);
  return page.doc.context.obj([x, y, x + width, y + height]);
};

/** Boxes are in points from the top left corner of the page as displayed. */
export function addLink(page: PDFPage, box: Box, target: LinkTarget): void {
  const { context } = page.doc;
  const link = context.obj({ Type: "Annot", Subtype: "Link", F: 4, Border: [0, 0, 0] });
  link.set(name("Rect"), rectOf(page, box));
  link.set(name("P"), page.ref);
  setTarget(page.doc, link, target);
  page.node.addAnnot(context.register(link));
}

/** What is left out stays as it is. */
export function changeLink({ page, dict }: FoundAnnotation, { box, target }: { box?: Box; target?: LinkTarget }): void {
  if (box) {
    dict.set(name("Rect"), rectOf(page, box));
    // The parts of a link that spans lines would stay behind.
    dict.delete(name("QuadPoints"));
  }
  if (target) setTarget(page.doc, dict, target);
}
