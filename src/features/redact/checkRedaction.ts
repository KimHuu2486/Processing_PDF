import { PDFDict, PDFDocument, PDFName, PDFStream } from "@cantoo/pdf-lib";

import { decodeText } from "../../pdf/bookmarks";
import { hasUnusedCharacters } from "../../pdf/cleanFonts";
import type { DisplayedBox } from "../../pdf/coveredText";
import { FONT_SYSTEM, type UnseenContent, unseenContent } from "../../pdf/hiddenText";
import { resolve } from "../../pdf/pageResources";
import type { RemovedText } from "../../pdf/quotedText";
import { coveredPixels } from "../../pdf/rasterPage";
import { reachableObjects } from "../../pdf/reachable";
import { withPdfReader } from "../../pdf/render";
import { describeError, isAbortError, JobError, toJobError } from "../../platform/errors";
import type { InputFile, OperationContext } from "../../platform/job";
import { message } from "./operation";

const PAGE_KEYS = new Set(["Type", "Parent", "MediaBox", "Resources", "Contents"]);
/** Places that can carry a copy of removed content. The result must not have them at all. */
const FORBIDDEN_KEYS = [
  "Metadata", "PieceInfo", "Thumb", "StructTreeRoot", "StructParent", "StructParents", "AcroForm", "EmbeddedFiles", "EF", "AF", "JavaScript", "JS",
  "AA", "LastModified", "Dests", "PresSteps", "Info",
].map((key) => PDFName.of(key));
/** JPEG does not keep black exact. */
const BLACK = 48;

function ensure(isTrue: boolean, what: string): void {
  if (!isTrue) throw new Error(what);
}

/** Languages are written into content, too, and are no text. */
const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/;

/** True if a page carries removed content besides what it shows. */
export function holdsRemoved({ texts, names, data }: UnseenContent, removed: RemovedText): boolean {
  return (
    texts.some((text) => !LANGUAGE.test(text) && removed.isQuotedIn(text)) || names.some((name) => removed.isNamedIn(name)) ||
    data.some((bytes) => removed.isStoredIn(bytes))
  );
}

/** Reads the finished file again and throws unless the removal can be confirmed. */
export async function checkRedaction(
  file: InputFile,
  { pageCount, images, removed }: {
    readonly pageCount: number;
    /** Boxes of each page that must be an image, with its pixels per point. */
    readonly images: ReadonlyMap<number, { readonly boxes: readonly DisplayedBox[]; readonly scale: number }>;
    readonly removed: RemovedText;
  },
  context: OperationContext,
): Promise<void> {
  try {
    const document = await PDFDocument.load(await file.blob.arrayBuffer(), { updateMetadata: false });
    ensure(document.getPageCount() === pageCount, "page count");
    ensure(!document.context.trailerInfo.Info, "document details");
    for (const index of images.keys()) {
      const { node } = document.getPage(index);
      ensure(node.keys().every((key) => PAGE_KEYS.has(key.decodeText())), "entries of an image page");
      const resources = resolve(document.context, node.get(PDFName.of("Resources")));
      ensure(resources instanceof PDFDict && resources.keys().length === 1 && resources.has(PDFName.of("XObject")), "resources of an image page");
      const objects = resolve(document.context, (resources as PDFDict).get(PDFName.of("XObject")));
      ensure(objects instanceof PDFDict && objects.keys().length === 1, "drawings of an image page");
    }
    const kept = document.getPageIndices().filter((index) => !images.has(index));
    for (const index of kept) ensure(!holdsRemoved(unseenContent(document, document.getPage(index)), removed), "removed content in a stream");
    ensure(!hasUnusedCharacters(document, kept), "a font with characters that no page shows");
    const reachable = reachableObjects(document);
    for (const [ref, object] of document.context.enumerateIndirectObjects()) {
      const type = object instanceof PDFStream ? object.dict.get(PDFName.of("Type")) : undefined;
      const isContainer = type === PDFName.of("ObjStm") || type === PDFName.of("XRef");
      ensure(isContainer || reachable.has(ref), "unused objects");
      const pending = [object instanceof PDFStream ? object.dict : object];
      for (let value = pending.pop(); value; value = pending.pop()) {
        const text = decodeText(value);
        if (text !== undefined) ensure(!removed.isQuotedIn(text), "a text that repeats removed content");
        if (value instanceof PDFDict) {
          const dict = value;
          if (!isContainer) FORBIDDEN_KEYS.forEach((key) => ensure(!dict.has(key), key.decodeText()));
          pending.push(...dict.entries().flatMap(([key, value]) => (key === FONT_SYSTEM ? [] : [value])));
        } else if ("asArray" in value) pending.push(...(value as { asArray(): typeof pending }).asArray());
      }
    }

    await withPdfReader(file, async (reader) => {
      let done = 0;
      for (const [index, { boxes, scale }] of images) {
        context.signal.throwIfAborted();
        await reader.withPage(index, async (page) => {
          const { items } = await page.getTextContent();
          ensure(items.length === 0, "text on an image page");
          ensure((await page.getAnnotations()).length === 0, "annotations on an image page");
        });
        if (boxes.length > 0) {
          await reader.render(index, { scale }, async (canvas, { scale: used }) => {
            const pixels = canvas.getContext("2d");
            for (const box of boxes) {
              const { left, top, width, height } = coveredPixels(box, used, canvas);
              // The outermost pixels blend with their neighbours when the image is drawn.
              const [w, h] = [width - 2, height - 2];
              if (w <= 0 || h <= 0) continue;
              const data = pixels?.getImageData(left + 1, top + 1, w, h).data;
              ensure(data !== undefined && data.every((value, at) => at % 4 === 3 || value <= BLACK), "a marked area");
            }
          });
        }
        done += 1;
        context.progress({ phase: "processing", fraction: 0.8 + (0.2 * done) / images.size, message: message("redact.checking", { page: done, total: images.size }) });
      }
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    if (error instanceof JobError && error.code === "out-of-memory") throw toJobError(error);
    throw new JobError("internal", { message: message("redact.error.check"), retryable: false, diagnostic: `Check failed: ${describeError(error)}` });
  }
}
