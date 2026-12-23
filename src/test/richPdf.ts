import { degrees, PDFDocument, PDFHexString, PDFName, type PDFPage, PDFString } from "@cantoo/pdf-lib";

import type { PageRotation } from "../pdf/types";
import { inputFile } from "./operation";

export interface RichPage {
  /** Left, bottom, width, height. */
  readonly media?: [number, number, number, number];
  readonly crop?: [number, number, number, number];
  readonly rotation?: PageRotation;
}

/** Page n shows the word `Pn` near the lower left corner of its visible box. */
export async function documentOf(pages: readonly RichPage[]): Promise<PDFDocument> {
  const document = await PDFDocument.create({ updateMetadata: false });
  pages.forEach(({ media = [0, 0, 300, 400], crop, rotation = 0 }, index) => {
    const page = document.addPage([media[2], media[3]]);
    page.setMediaBox(...media);
    if (crop) page.setCropBox(...crop);
    page.setRotation(degrees(rotation));
    const box = page.getCropBox();
    page.drawText(`P${index + 1}`, { x: box.x + 50, y: box.y + 60, size: 14 });
  });
  return document;
}

export const plainPages = (count: number): RichPage[] => Array.from({ length: count }, () => ({}));

export async function fileOf(document: PDFDocument, name?: string) {
  return inputFile(await document.save({ updateFieldAppearances: false }), name);
}

export function addLink(page: PDFPage, target: PDFPage, rect = [10, 10, 60, 30]): void {
  const { context } = page.doc;
  page.node.addAnnot(
    context.register(
      context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], Dest: [target.ref, "XYZ", 20, 200, null] }),
    ),
  );
}

/** Chương 1 (page 1) > Mục 1.1 (page 2); Phụ lục (page 3, by named destination). */
export function addOutline(document: PDFDocument): void {
  const { context } = document;
  const pages = document.getPages();
  const [root, first, child, last] = [context.nextRef(), context.nextRef(), context.nextRef(), context.nextRef()];
  context.assign(root, context.obj({ Type: "Outlines", First: first, Last: last, Count: 3 }));
  context.assign(first, context.obj({
    Title: PDFHexString.fromText("Chương 1"), Parent: root, Next: last, First: child, Last: child, Count: 1,
    Dest: [pages[0].ref, "Fit"],
  }));
  context.assign(child, context.obj({
    Title: PDFHexString.fromText("Mục 1.1"), Parent: first,
    A: { S: "GoTo", D: [pages[1].ref, "XYZ", 0, 321, null] },
  }));
  context.assign(last, context.obj({ Title: PDFHexString.fromText("Phụ lục"), Parent: root, Prev: first, Dest: PDFString.of("phu-luc") }));
  document.catalog.set(PDFName.of("Outlines"), root);
  document.catalog.set(PDFName.of("Names"), context.obj({
    Dests: { Names: [PDFString.of("phu-luc"), [pages[2].ref, "Fit"]] },
  }));
}
