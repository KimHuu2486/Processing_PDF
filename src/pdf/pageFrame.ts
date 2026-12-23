import { PDFName, PDFNumber, type PDFPage } from "@cantoo/pdf-lib";

import { normalizeRotation, type PdfBox } from "./geometry";
import type { PageRotation } from "./types";

/** PDF order: x' = a x + c y + e, y' = b x + d y + f. */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

export function applyMatrix([a, b, c, d, e, f]: Matrix, x: number, y: number): { x: number; y: number } {
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

/** The matrix that applies `first` and then `second`. */
export function combineMatrices(first: Matrix, second: Matrix): Matrix {
  const [a, b, c, d, e, f] = first;
  const origin = applyMatrix(second, e, f);
  return [
    second[0] * a + second[2] * b,
    second[1] * a + second[3] * b,
    second[0] * c + second[2] * d,
    second[1] * c + second[3] * d,
    origin.x,
    origin.y,
  ];
}

/** The upright box around a transformed box. */
export function transformBox(matrix: Matrix, { x, y, width, height }: PdfBox): PdfBox {
  const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([px, py]) =>
    applyMatrix(matrix, px, py));
  const left = Math.min(...corners.map((corner) => corner.x));
  const bottom = Math.min(...corners.map((corner) => corner.y));
  return {
    x: left,
    y: bottom,
    width: Math.max(...corners.map((corner) => corner.x)) - left,
    height: Math.max(...corners.map((corner) => corner.y)) - bottom,
  };
}

/**
 * The page as displayed: origin at its lower left corner, x to the right and y
 * up, whatever its rotation and boxes are.
 */
export interface PageFrame {
  readonly width: number;
  readonly height: number;
  readonly rotation: PageRotation;
  /** The visible part of the page in PDF coordinates. */
  readonly box: PdfBox;
  /** From displayed to PDF coordinates. */
  readonly toPdf: Matrix;
}

export function frameOfBox(box: PdfBox, rotation: PageRotation): PageFrame {
  const { x, y, width, height } = box;
  switch (rotation) {
    case 0:
      return { width, height, rotation, box, toPdf: [1, 0, 0, 1, x, y] };
    case 90:
      return { width: height, height: width, rotation, box, toPdf: [0, 1, -1, 0, x + width, y] };
    case 180:
      return { width, height, rotation, box, toPdf: [-1, 0, 0, -1, x + width, y + height] };
    case 270:
      return { width: height, height: width, rotation, box, toPdf: [0, -1, 1, 0, x, y + height] };
  }
}

/** Viewers show the part of the CropBox that lies on the MediaBox. */
export function visibleBox(page: PDFPage): PdfBox {
  const [media, crop] = [page.getMediaBox(), page.getCropBox()];
  const x = Math.max(media.x, crop.x);
  const y = Math.max(media.y, crop.y);
  const width = Math.min(media.x + media.width, crop.x + crop.width) - x;
  const height = Math.min(media.y + media.height, crop.y + crop.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : media;
}

export function frameOf(page: PDFPage): PageFrame {
  return frameOfBox(visibleBox(page), normalizeRotation(page.getRotation().angle));
}

/** Points per unit of the page. */
function unitOf(page: PDFPage): number {
  const unit = page.node.lookup(PDFName.of("UserUnit"));
  return unit instanceof PDFNumber && unit.asNumber() > 0 ? unit.asNumber() : 1;
}

/** From points from the top left of the displayed page, as screens use them, to the frame of the page. */
export function displayedToFrame(page: PDFPage, { x, y, width, height }: PdfBox): PdfBox {
  const scale = unitOf(page);
  return { x: x / scale, y: frameOf(page).height - (y + height) / scale, width: width / scale, height: height / scale };
}

/** From points from the top left of the displayed page to the coordinates of its content. */
export function displayedToPage(page: PDFPage, box: PdfBox): PdfBox {
  return transformBox(frameOf(page).toPdf, displayedToFrame(page, box));
}

/** The opposite of `displayedToPage`. */
export function pageToDisplayed(page: PDFPage, box: PdfBox): PdfBox {
  const frame = frameOf(page);
  const [a, b, c, d, e, f] = frame.toPdf;
  // The matrix only turns and moves, so its transpose turns back.
  const inFrame = transformBox([a, c, b, d, -(a * e + b * f), -(c * e + d * f)], box);
  const scale = unitOf(page);
  return {
    x: inFrame.x * scale, y: (frame.height - inFrame.y - inFrame.height) * scale, width: inFrame.width * scale, height: inFrame.height * scale,
  };
}
