import type { PDFDocument, PDFFont, PDFPage, PDFPageDrawTextOptions } from "@cantoo/pdf-lib";

/** Be Vietnam Pro, embedded in one document. */
export interface TextFont {
  /** For layouts that write their own text operators; their text must be in NFC. */
  readonly font: PDFFont;
  widthOfText(text: string, size: number): number;
  /** Characters of the text that the font would draw as empty boxes. */
  missingCharacters(text: string): string;
  drawText(page: PDFPage, text: string, options: Omit<PDFPageDrawTextOptions, "font">): void;
}

const loadFontModules = () =>
  Promise.all([import("@cantoo/fontkit"), import("./fonts/BeVietnamPro-Regular.ttf?inline")]);

/**
 * Loads the font early. Operations that always write text call this when their module loads, so
 * that they still run after the connection is lost. A failure shows when the font is used.
 */
export function preloadTextFont(): void {
  loadFontModules().catch(() => {});
}

/**
 * Embeds the font for text that a tool writes into a PDF. The font and its
 * engine load on first use, as chunks of the app rather than a separate fetch.
 *
 * Do not pass `features` to embedFont: fontkit then replaces digits with
 * superscripts, which text extraction does not reveal.
 */
export async function embedTextFont(document: PDFDocument): Promise<TextFont> {
  const [fontkit, { default: dataUrl }] = await loadFontModules();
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
