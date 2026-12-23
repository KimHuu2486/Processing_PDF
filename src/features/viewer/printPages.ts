import type { PDFDocumentProxy } from "pdfjs-dist";

import { releaseCanvas } from "./drawPage";
import { CSS_UNITS, type Size } from "./viewLayout";

/** Fine enough for text, and an A4 page stays below 4 million pixels. */
const DOTS_PER_INCH = 200;
/** A0 at a lower resolution, instead of a canvas that the browser refuses. */
const MAX_PIXELS = 16_000_000;
const JPEG_QUALITY = 0.92;

const points = (value: number) => `${Math.round(value * 100) / 100}pt`;

/** Style rules that give each printed page the size of its PDF page. */
export function pageRules(sizes: readonly Size[]): { css: string; names: string[] } {
  const known = new Map<string, string>();
  const names = sizes.map(({ width, height }) => {
    const size = `${points(width)} ${points(height)}`;
    if (!known.has(size)) known.set(size, `size-${known.size}`);
    return known.get(size)!;
  });
  const rules = [...known].map(([size, name]) => `@page ${name} { size: ${size}; margin: 0 }`);
  // Browsers without named pages at least get the size of the first page.
  if (known.size > 0) rules.unshift(`@page { size: ${[...known.keys()][0]}; margin: 0 }`);
  return { css: rules.join("\n"), names };
}

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The page is too large to print"))), "image/jpeg", JPEG_QUALITY),
  );

export interface PrintSheet {
  remove(): void;
}

/**
 * Draws every page for paper, turned as the file says and not as the view is turned. The pages
 * wait in the document, where only a print shows them.
 */
export async function preparePrint(
  document: PDFDocumentProxy,
  onPage: (number: number) => void,
  signal: AbortSignal,
): Promise<PrintSheet> {
  const page = window.document;
  const sheet = page.createElement("div");
  sheet.className = "viewer-print";
  sheet.setAttribute("aria-hidden", "true");
  const urls: string[] = [];
  const remove = () => {
    sheet.remove();
    page.body.classList.remove("is-printing-pages");
    urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  };
  try {
    const sizes: Size[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      signal.throwIfAborted();
      onPage(number);
      const source = await document.getPage(number);
      const { width, height } = source.getViewport({ scale: 1 });
      sizes.push({ width, height });
      const scale = Math.min(DOTS_PER_INCH / 72, Math.sqrt(MAX_PIXELS / (width * height)));
      const viewport = source.getViewport({ scale });
      const canvas = page.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      try {
        await source.render({ canvas, viewport, intent: "print" }).promise;
        signal.throwIfAborted();
        urls.push(URL.createObjectURL(await toBlob(canvas)));
      } finally {
        releaseCanvas(canvas);
        source.cleanup();
      }
      const image = page.createElement("img");
      image.alt = "";
      const loaded = new Promise<void>((resolve, reject) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => reject(new Error("The printed page did not load")), { once: true });
      });
      image.src = urls[urls.length - 1];
      await loaded;
      const paper = page.createElement("div");
      paper.append(image);
      sheet.append(paper);
    }
    signal.throwIfAborted();
    const { css, names } = pageRules(sizes);
    names.forEach((name, index) => {
      const { style } = sheet.children[index] as HTMLElement;
      style.setProperty("page", name);
      style.width = points(sizes[index].width);
      // A hair less than the paper: rounding up would add an empty page.
      style.height = points(sizes[index].height - 1 / CSS_UNITS);
    });
    const rules = page.createElement("style");
    rules.textContent = css;
    sheet.prepend(rules);
    page.body.append(sheet);
    page.body.classList.add("is-printing-pages");
    return { remove };
  } catch (error) {
    remove();
    throw error;
  }
}
