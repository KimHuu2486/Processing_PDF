/** Shows text on a page in the font that operations write into the PDF. */
export const PAGE_TEXT_FAMILY = "PDF Tools Page Text";

let loading: Promise<void> | null = null;

/** Until it has loaded, text shows in another font. A failure is tried again at the next call. */
export function loadPageTextFont(): Promise<void> {
  loading ??= import("../../../pdf/fonts/BeVietnamPro-Regular.ttf?inline")
    .then(async ({ default: dataUrl }) => {
      const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (character) => character.charCodeAt(0));
      document.fonts.add(await new FontFace(PAGE_TEXT_FAMILY, bytes).load());
    })
    .catch(() => {
      loading = null;
    });
  return loading;
}

let canvas: CanvasRenderingContext2D | null = null;

/** Width of one line, in the unit of the size. */
export function measurePageText(text: string, size: number): number {
  canvas ??= document.createElement("canvas").getContext("2d");
  if (!canvas) return text.length * size * 0.6;
  // A large size, because browsers round the widths of small text.
  canvas.font = `100px "${PAGE_TEXT_FAMILY}", sans-serif`;
  return (canvas.measureText(text.normalize("NFC")).width * size) / 100;
}
