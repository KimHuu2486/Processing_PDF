/**
 * Reads and renders PDF pages with PDF.js, without a DOM. Meant for operations:
 * it needs a worker with OffscreenCanvas (Safari 16.4, March 2023, or later).
 * PDF.js parses in a nested worker, which ends together with the operation's.
 */
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import {
  getDocument,
  type PDFDocumentLoadingTask,
  PDFWorker,
  version,
} from "pdfjs-dist/legacy/build/pdf.mjs";
// The legacy build has the same engine with polyfills for older browsers.
import pdfWorkerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

import { describeError, JobError } from "../platform/errors";
import type { InputFile } from "../platform/job";
import { coreMessage } from "../platform/messages";

export const POINTS_PER_INCH = 72;
/** What every supported browser can allocate. An A4 page fits at 600 dpi. */
export const MAX_CANVAS_SIDE = 16_384;
const MAX_CANVAS_PIXELS = 50_000_000;
/** Fonts and images shared between pages are dropped this often. */
const PAGES_PER_CLEANUP = 20;

export interface PageSize {
  readonly width: number;
  readonly height: number;
}

export interface RenderOptions {
  /** Pixels per point: dpi / 72. */
  readonly scale: number;
  /** Leaves unpainted areas transparent instead of white. */
  readonly transparent?: boolean;
}

export interface RenderInfo {
  /** Lower than requested if the page would not fit in a canvas. */
  readonly scale: number;
}

export interface PdfReader {
  readonly pageCount: number;
  /** Size in points as displayed: the visible box after /Rotate and /UserUnit. */
  pageSize(index: number): Promise<PageSize>;
  /** The canvas is released when `handle` settles; take a copy of what must last. */
  render<T>(
    index: number,
    options: RenderOptions,
    handle: (canvas: OffscreenCanvas, info: RenderInfo) => Promise<T>,
  ): Promise<T>;
  /** Direct access to a PDF.js page, whose data is dropped afterwards. */
  withPage<T>(index: number, handle: (page: PDFPageProxy) => Promise<T>): Promise<T>;
}

/** Creates a canvas, or fails in a way that tells the user what to do. */
export function createCanvas(
  width: number,
  height: number,
  settings?: CanvasRenderingContext2DSettings,
): { canvas: OffscreenCanvas; context: OffscreenCanvasRenderingContext2D } {
  if (typeof OffscreenCanvas === "undefined") throw outdatedBrowser("OffscreenCanvas is missing");
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", settings);
  if (!context) throw new JobError("out-of-memory", { diagnostic: `No context for ${width} x ${height}` });
  return { canvas, context };
}

/** Browsers free the pixels at once, instead of at the next garbage collection. */
export function releaseCanvas(canvas: OffscreenCanvas): void {
  canvas.width = 0;
  canvas.height = 0;
}

/** Null if the browser cannot write this format; browsers then return a PNG. */
export async function encodeCanvas(
  canvas: OffscreenCanvas,
  type: string,
  quality?: number,
): Promise<Blob | null> {
  const blob = await canvas.convertToBlob({ type, quality });
  return blob.type === type ? blob : null;
}

function outdatedBrowser(diagnostic: string): JobError {
  return new JobError("internal", {
    message: coreMessage("core.input.pdf-unreadable"),
    retryable: false,
    diagnostic,
  });
}

class CanvasFactory {
  create(width: number, height: number) {
    return createCanvas(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)), {
      willReadFrequently: true,
    });
  }

  reset({ canvas }: { canvas: OffscreenCanvas }, width: number, height: number) {
    canvas.width = Math.max(1, Math.ceil(width));
    canvas.height = Math.max(1, Math.ceil(height));
  }

  destroy(entry: { canvas: OffscreenCanvas | null; context: unknown }) {
    if (entry.canvas) releaseCanvas(entry.canvas);
    entry.canvas = null;
    entry.context = null;
  }
}

const noFilter = () => "none";
/** SVG filters need a DOM. PDF.js computes soft masks from pixels without them. */
class FilterFactory {
  addFilter = noFilter;
  addHCMFilter = noFilter;
  addAlphaFilter = noFilter;
  addLuminosityFilter = noFilter;
  addKnockoutFilter = noFilter;
  addHighlightHCMFilter = noFilter;
  addSelectionHCMFilter = noFilter;
  addSelectionFilter = noFilter;
  createSelectionStyle = () => null;
  destroy() {}
}

/** The files that the pdfjs-assets plugin in vite.config.ts provides. */
function assetUrls() {
  if (typeof location === "undefined") return {};
  // Built code runs from assets/. A literal `new URL(..., import.meta.url)`
  // would make Vite look for the files at build time.
  const from = import.meta.env.DEV ? `${location.origin}/assets/` : import.meta.url;
  const root = new URL(`../pdfjs/${version}/`, from);
  return {
    cMapUrl: `${root}cmaps/`,
    standardFontDataUrl: `${root}standard_fonts/`,
    wasmUrl: `${root}wasm/`,
    iccUrl: `${root}iccs/`,
    useWorkerFetch: true,
  };
}

function readError(error: unknown, file: string): JobError {
  if (error instanceof JobError) return error;
  const diagnostic = describeError(error);
  const name = error instanceof Error ? error.name : "";
  if (name === "PasswordException") return new JobError("encrypted-pdf", { file, diagnostic });
  if (name === "InvalidPDFException") return new JobError("corrupt-pdf", { file, diagnostic });
  return new JobError("internal", { message: coreMessage("core.input.pdf-unreadable"), file, diagnostic });
}

class Reader implements PdfReader {
  private pagesSinceCleanup = 0;

  constructor(private readonly document: PDFDocumentProxy, private readonly file: string) {}

  get pageCount() {
    return this.document.numPages;
  }

  pageSize(index: number): Promise<PageSize> {
    return this.withPage(index, async (page) => {
      const { width, height } = page.getViewport({ scale: 1 });
      return { width, height };
    });
  }

  async withPage<T>(index: number, handle: (page: PDFPageProxy) => Promise<T>): Promise<T> {
    let page: PDFPageProxy;
    try {
      page = await this.document.getPage(index + 1);
    } catch (error) {
      throw readError(error, this.file);
    }
    try {
      return await handle(page);
    } finally {
      page.cleanup();
      this.pagesSinceCleanup += 1;
      if (this.pagesSinceCleanup >= PAGES_PER_CLEANUP) {
        this.pagesSinceCleanup = 0;
        await this.document.cleanup();
      }
    }
  }

  render<T>(
    index: number,
    { scale: requested, transparent = false }: RenderOptions,
    handle: (canvas: OffscreenCanvas, info: RenderInfo) => Promise<T>,
  ): Promise<T> {
    return this.withPage(index, async (page) => {
      const { width, height } = page.getViewport({ scale: 1 });
      const scale = Math.min(
        requested,
        MAX_CANVAS_SIDE / Math.max(width, height),
        Math.sqrt(MAX_CANVAS_PIXELS / (width * height)),
      );
      const { canvas, context } = createCanvas(
        Math.max(1, Math.round(width * scale)),
        Math.max(1, Math.round(height * scale)),
        { alpha: transparent, willReadFrequently: true },
      );
      try {
        try {
          await page.render({
            canvas: null,
            canvasContext: context as unknown as CanvasRenderingContext2D,
            viewport: page.getViewport({ scale }),
            background: transparent ? "rgba(0, 0, 0, 0)" : "white",
          }).promise;
        } catch (error) {
          throw readError(error, this.file);
        }
        return await handle(canvas, { scale });
      } finally {
        releaseCanvas(canvas);
      }
    });
  }
}

/** Opens a PDF for reading and closes it when `handle` settles. Errors name the file. */
export async function withPdfReader<T>(
  { blob, name: file }: InputFile,
  handle: (reader: PdfReader) => Promise<T>,
): Promise<T> {
  const data = new Uint8Array(await blob.arrayBuffer());
  let port: Worker | undefined;
  let worker: PDFWorker | undefined;
  let task: PDFDocumentLoadingTask | undefined;
  try {
    // Without a port PDF.js looks for `window`, then takes over this worker's own messages.
    if (typeof Worker !== "undefined") {
      port = new Worker(pdfWorkerUrl, { type: "module" });
      worker = new PDFWorker({ port: port as unknown as null });
    } else if (typeof process === "undefined") {
      // In Node, which runs the unit tests, PDF.js needs no worker.
      throw outdatedBrowser("Nested workers are missing");
    }
    task = getDocument({
      ...assetUrls(),
      data,
      worker,
      stopAtErrors: true,
      // Draw glyph outlines: a worker has no document to add fonts to.
      disableFontFace: true,
      useSystemFonts: false,
      CanvasFactory,
      FilterFactory,
    });
    let document: PDFDocumentProxy;
    try {
      document = await task.promise;
    } catch (error) {
      throw readError(error, file);
    }
    if (document.numPages < 1) throw new JobError("empty-pdf", { file });
    return await handle(new Reader(document, file));
  } finally {
    await task?.destroy().catch(() => {});
    worker?.destroy();
    port?.terminate();
  }
}
