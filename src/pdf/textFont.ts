import * as fontkit from "@cantoo/fontkit";
import type { PDFDocument, PDFFont, PDFPage, PDFPageDrawTextOptions } from "@cantoo/pdf-lib";

import dataUrl from "./fonts/BeVietnamPro-Regular.ttf?inline";

/** Be Vietnam Pro, embedded in one document. */
export interface TextFont {
  /** For layouts that write their own text operators; their text must be in NFC. */
  readonly font: PDFFont;
  widthOfText(text: string, size: number): number;
  /** Characters of the text that the font would draw as empty boxes. */
  missingCharacters(text: string): string;
  drawText(page: PDFPage, text: string, options: Omit<PDFPageDrawTextOptions, "font">): void;
}

/**
 * Embeds the font for text that a tool writes into a PDF. The font and its
 * engine load together with the operation that needs them, so that a tool
 * which is open keeps working offline.
 *
 * Do not pass `features` to embedFont: fontkit then replaces digits with
 * superscripts, which text extraction does not reveal.
 */
export async function embedTextFont(document: PDFDocument): Promise<TextFont> {
  document.registerFontkit(fontkit);
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (character) =>
    character.charCodeAt(0),
  );
  const font = await document.embedFont(bytes, { subset: true });
  // One form for every input, so glyph lookup does not depend on the shaper.
  const compose = (text: string) => text.normalize("NFC");
  const known = new Set(font.getCharacterSet());
  return {
    missingCharacters: (text) =>
      [...new Set(compose(text).replace(/\s/g, ""))]
        .filter((character) => !known.has(character.codePointAt(0) ?? 0))
        .join(""),
    font,
    widthOfText: (text, size) => font.widthOfTextAtSize(compose(text), size),
    drawText: (page, text, options) => page.drawText(compose(text), { ...options, font }),
  };
}
