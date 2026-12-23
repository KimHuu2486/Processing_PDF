import type { PDFDocument, PDFFont, PDFPage, PDFPageDrawTextOptions } from "@cantoo/pdf-lib";

/** Be Vietnam Pro, embedded in one document. */
export interface TextFont {
  /** For layouts that write their own text operators; their text must be in NFC. */
  readonly font: PDFFont;
  widthOfText(text: string, size: number): number;
  drawText(page: PDFPage, text: string, options: Omit<PDFPageDrawTextOptions, "font">): void;
}

/**
 * Embeds the font for text that a tool writes into a PDF. The font and its
 * engine load on first use, as chunks of the app rather than a separate fetch.
 *
 * Do not pass `features` to embedFont: fontkit then replaces digits with
 * superscripts, which text extraction does not reveal.
 */
export async function embedTextFont(document: PDFDocument): Promise<TextFont> {
  const [fontkit, { default: dataUrl }] = await Promise.all([
    import("@cantoo/fontkit"),
    import("./fonts/BeVietnamPro-Regular.ttf?inline"),
  ]);
  document.registerFontkit(fontkit);
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (character) =>
    character.charCodeAt(0),
  );
  const font = await document.embedFont(bytes, { subset: true });
  // One form for every input, so glyph lookup does not depend on the shaper.
  const compose = (text: string) => text.normalize("NFC");
  return {
    font,
    widthOfText: (text, size) => font.widthOfTextAtSize(compose(text), size),
    drawText: (page, text, options) => page.drawText(compose(text), { ...options, font }),
  };
}
