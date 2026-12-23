import {
  type PDFContext,
  PDFDocument,
  PDFName,
  PDFObjectCopier,
  PDFStream,
} from "@cantoo/pdf-lib";

import { formatPages } from "../../pdf/copyWarnings";
import { loadPdf } from "../../pdf/document";
import { suffixedFileName } from "../../pdf/naming";
import { createImageFinder } from "../../pdf/pageImages";
import { resolve } from "../../pdf/pageResources";
import { eachPage, selectPages } from "../../pdf/pageSelection";
import { encodeCanvas, withPdfReader } from "../../pdf/render";
import { decodeStream, readNumber } from "../../pdf/streams";
import { JobError } from "../../platform/errors";
import type { Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { extractImagesOperation } from "./extractImages";
import { message } from "./operation";

interface Picture {
  readonly blob: Blob;
  readonly extension: string;
}

const START_OF_FRAME = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

/** Number of colour components, or undefined if this is not a whole JPEG header. */
function jpegComponents(bytes: Uint8Array): number | undefined {
  for (let at = 2; bytes[0] === 0xff && bytes[1] === 0xd8 && at + 9 < bytes.length; ) {
    if (bytes[at] !== 0xff) return undefined;
    if (START_OF_FRAME.has(bytes[at + 1])) return bytes[at + 9];
    at += bytes[at + 1] === 0xff ? 1 : 2 + (bytes[at + 2] << 8) + bytes[at + 3];
  }
  return undefined;
}

/** The file as it was before it was put into the PDF, unless the PDF changes its look. */
function originalPicture(context: PDFContext, stream: PDFStream): Picture | null {
  const has = (key: string) => resolve(context, stream.dict.get(PDFName.of(key))) !== undefined;
  if (has("SMask") || has("Mask") || has("ImageMask")) return null;
  let decoded: ReturnType<typeof decodeStream>;
  try {
    decoded = decodeStream(context, stream);
  } catch {
    return null;
  }
  const { bytes, imageFilter } = decoded;
  const blob = (type: string) => new Blob([bytes as Uint8Array<ArrayBuffer>], { type });
  if (imageFilter === "DCTDecode" || imageFilter === "DCT") {
    const components = jpegComponents(bytes);
    // Viewers undo the inversion of CMYK files themselves; for others /Decode matters.
    if (!components || (components !== 4 && has("Decode"))) return null;
    return { blob: blob("image/jpeg"), extension: ".jpg" };
  }
  if (imageFilter === "JPXDecode" && !has("Decode")) {
    const isBoxed = bytes[4] === 0x6a && bytes[5] === 0x50;
    return isBoxed
      ? { blob: blob("image/jp2"), extension: ".jp2" }
      : { blob: blob("image/j2c"), extension: ".j2c" };
  }
  return null;
}

/**
 * Puts each image alone on a page of one point per pixel. Rendering that page
 * applies every filter, colour space, mask and /Decode array as a viewer does.
 */
async function imagePages(source: PDFContext, streams: readonly PDFStream[]): Promise<Blob> {
  const document = await PDFDocument.create();
  const copier = PDFObjectCopier.for(source, document.context);
  for (const stream of streams) {
    const width = readNumber(source, stream.dict, "Width") ?? 1;
    const height = readNumber(source, stream.dict, "Height") ?? 1;
    const page = document.addPage([width, height]);
    page.node.setXObject(PDFName.of("Im"), document.context.register(copier.copy(stream)));
    page.node.set(
      PDFName.of("Contents"),
      document.context.register(document.context.stream(`${width} 0 0 ${height} 0 0 cm /Im Do`)),
    );
  }
  return new Blob([(await document.save()) as Uint8Array<ArrayBuffer>]);
}

async function areEqual(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size || a.type !== b.type) return false;
  const [left, right] = (await Promise.all([a.arrayBuffer(), b.arrayBuffer()])).map((buffer) => new Uint8Array(buffer));
  return left.every((value, index) => value === right[index]);
}

export default defineOperation(extractImagesOperation, async ({ file, pages }, context) => {
  context.progress({ phase: "loading", fraction: null });
  const document = await loadPdf(file);
  const findImages = createImageFinder(document);
  const streams = new Set<PDFStream>();
  const inline: number[] = [];
  for (const index of selectPages(pages, document.getPageCount())) {
    const { images, hasInlineImages } = findImages(index);
    images.forEach((image) => streams.add(image));
    if (hasInlineImages) inline.push(index + 1);
  }

  const ordered = [...streams];
  const originals = ordered.map((stream) => originalPicture(document.context, stream));
  const toRender = ordered.filter((_, position) => !originals[position]);
  const pictures: Picture[] = [];
  let reduced = false;
  const add = async (picture: Picture) => {
    for (const known of pictures) if (await areEqual(known.blob, picture.blob)) return;
    pictures.push(picture);
  };

  const takeAll = (render: (position: number) => Promise<Picture>) =>
    eachPage(
      ordered.map((_, position) => position),
      context,
      ({ page, total }) => message("pdf-to-images.extracting", { image: page, total }),
      async (position) => add(originals[position] ?? (await render(toRender.indexOf(ordered[position])))),
    );

  if (toRender.length === 0) {
    await takeAll(() => Promise.reject(new Error("Nothing to render")));
  } else {
    const blob = await imagePages(document.context, toRender);
    await withPdfReader({ ...file, blob }, (reader) =>
      takeAll((position) =>
        reader.render(position, { scale: 1, transparent: true }, async (canvas, { scale }) => {
          if (scale < 1) reduced = true;
          const png = await encodeCanvas(canvas, "image/png");
          if (!png) throw new JobError("internal", { diagnostic: "No PNG encoder" });
          return { blob: png, extension: ".png" };
        })));
  }
  if (pictures.length === 0) {
    const key = inline.length ? "pdf-to-images.only-inline-images" : "pdf-to-images.no-images";
    throw new JobError("unsupported-file", { message: message(key), file: file.name });
  }

  const digits = String(pictures.length).length;
  const warnings: Message[] = [];
  if (inline.length) warnings.push(message("pdf-to-images.inline-images", { pages: formatPages(inline) }));
  if (reduced) warnings.push(message("pdf-to-images.image-reduced"));
  return {
    files: pictures.map(({ blob, extension }, index) => ({
      name: suffixedFileName(file.name, `_image-${String(index + 1).padStart(digits, "0")}`, extension),
      mimeType: blob.type,
      blob,
    })),
    warnings,
  };
});
