import { type PDFPage, rgb } from "@cantoo/pdf-lib";

import { drawOnPage } from "../../pdf/pageContent";
import type { TextFont } from "../../pdf/textFont";
import { invalidInput } from "../../pdf/validation";
import { type EdgeTexts, message } from "./operation";

const PLACES = ["left", "center", "right"] as const;
/** Space between texts on one line, relative to the font size. */
const GAP = 1;
/** Distance from the baseline to the top of a line without high accents. */
const ASCENT = 0.8;
const DESCENT = 0.2;

export interface EdgeTextOptions {
  readonly font: TextFont;
  readonly fontSize: number;
  readonly margin: number;
  /** One-based page number, for messages. */
  readonly pageNumber: number;
  /** Swaps left and right. */
  readonly mirrored: boolean;
}

export function checkCharacters(font: TextFont, texts: readonly (string | undefined)[]): void {
  const missing = font.missingCharacters(texts.join(""));
  if (missing) throw invalidInput(message("page-numbers.error.characters", { characters: missing }));
}

/** Replaces known tokens in one pass, so that values are never interpreted. */
export function fillTokens(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (match, token: string) => (Object.hasOwn(values, token) ? values[token] : match));
}

/** Writes texts along the top and bottom edges, shrunk where they would overlap. */
export function drawEdgeTexts(
  page: PDFPage,
  edges: { readonly top?: EdgeTexts; readonly bottom?: EdgeTexts },
  { font, fontSize, margin, pageNumber, mirrored }: EdgeTextOptions,
): void {
  drawOnPage(page, "over", (canvas, frame) => {
    const available = frame.width - 2 * margin;
    if (available < fontSize || frame.height - 2 * margin < fontSize) {
      throw invalidInput(message("page-numbers.error.page-too-small", { page: pageNumber }));
    }
    for (const edge of ["top", "bottom"] as const) {
      const texts = edges[edge];
      const entries = PLACES.flatMap((place) => {
        const text = texts?.[place]?.trim();
        const side = mirrored && place !== "center" ? (place === "left" ? "right" : "left") : place;
        return text ? [{ text, side, width: font.widthOfText(text, fontSize) }] : [];
      });
      const hasCenter = entries.some(({ side }) => side === "center");
      const gap = GAP * fontSize;
      // The centre text needs equal room on both sides.
      const slot = entries.length === 1
        ? available
        : hasCenter ? (available - 2 * gap) / 3 : (available - gap) / 2;
      const sideWidths = entries.filter(({ side }) => side !== "center").map(({ width }) => width);
      const centerWidth = entries.find(({ side }) => side === "center")?.width ?? 0;
      const fits = hasCenter
        ? centerWidth / 2 + gap + Math.max(0, ...sideWidths) <= available / 2 || entries.length === 1 && centerWidth <= available
        : sideWidths.reduce((sum, width) => sum + width, 0) + gap * (entries.length - 1) <= available;
      for (const { text, side, width } of entries) {
        const scale = fits ? 1 : Math.min(1, slot / width);
        const drawn = width * scale;
        const x = side === "left" ? margin : side === "right" ? frame.width - margin - drawn : (frame.width - drawn) / 2;
        const y = edge === "top" ? frame.height - margin - ASCENT * fontSize : margin + DESCENT * fontSize;
        font.drawText(canvas, text, { x, y, size: fontSize * scale, color: rgb(0.12, 0.12, 0.14) });
      }
    }
  });
}
