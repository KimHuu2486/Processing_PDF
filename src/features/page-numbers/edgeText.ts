import { type PDFPage, rgb } from "@cantoo/pdf-lib";

import { drawOnPage } from "../../pdf/pageContent";
import type { TextFont } from "../../pdf/textFont";
import { invalidInput } from "../../pdf/validation";
import { type EdgeLayoutOptions, type Edges, layOutEdgeTexts } from "./edgeLayout";
import { message } from "./operation";

export function checkCharacters(font: TextFont, texts: readonly (string | undefined)[]): void {
  const missing = font.missingCharacters(texts.join(""));
  if (missing) throw invalidInput(message("page-numbers.error.characters", { characters: missing }));
}

export interface EdgeTextOptions extends EdgeLayoutOptions {
  readonly font: TextFont;
  /** One-based page number, for messages. */
  readonly pageNumber: number;
}

/** Writes texts along the top and bottom edges, shrunk where they would overlap. */
export function drawEdgeTexts(page: PDFPage, edges: Edges, { font, pageNumber, ...options }: EdgeTextOptions): void {
  drawOnPage(page, "over", (canvas, frame) => {
    const lines = layOutEdgeTexts(frame, edges, (text, size) => font.widthOfText(text, size), options);
    if (!lines) throw invalidInput(message("page-numbers.error.page-too-small", { page: pageNumber }));
    for (const { text, ...place } of lines) font.drawText(canvas, text, { ...place, color: rgb(0.12, 0.12, 0.14) });
  });
}
