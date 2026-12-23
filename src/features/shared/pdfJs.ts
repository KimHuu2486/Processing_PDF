import {
  GlobalWorkerOptions,
  getDocument as createDocument,
  PDFWorker,
  version,
} from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
// Start loading the worker with the tool, preserving offline use after page load.
let owner: PDFWorker | undefined = typeof Worker === "undefined" ? undefined : createOwner();

function createOwner() {
  const worker = PDFWorker.create({});
  void worker.promise.catch(() => {
    worker.destroy();
    if (owner === worker) owner = undefined;
  });
  return worker;
}

/**
 * Decoders and fonts that PDF.js loads only when a document needs them.
 * Without them, JPEG 2000 images and some text disappear without an error.
 */
export function pdfJsAssetUrls(root: string) {
  return {
    cMapUrl: `${root}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${root}standard_fonts/`,
    wasmUrl: `${root}wasm/`,
    iccUrl: `${root}iccs/`,
  };
}

/** Written by the pdfjs-assets plugin in vite.config.ts. */
const assetUrls =
  typeof document === "undefined"
    ? {}
    : pdfJsAssetUrls(
        new URL(`${import.meta.env.BASE_URL}pdfjs/${version}/`, document.baseURI).href,
      );

/** Loading tasks borrow this worker; task.destroy() only closes their document. */
export function getDocument(parameters: Parameters<typeof createDocument>[0]) {
  if (!owner || owner.destroyed) {
    owner = createOwner();
  }
  return createDocument({ ...assetUrls, ...parameters, worker: owner });
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    owner?.destroy();
  });
}
