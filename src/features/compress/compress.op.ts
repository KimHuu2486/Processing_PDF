import { type PDFContext, PDFName, PDFRawStream, PDFStream } from "@cantoo/pdf-lib";
import { zlibSync } from "fflate";

import { loadPdf, savePdf } from "../../pdf/document";
import { measureImages } from "../../pdf/imageSizes";
import { resolve } from "../../pdf/pageResources";
import { dropUnreachable, reachableObjects } from "../../pdf/reachable";
import { isSigned } from "../../pdf/signatures";
import { decodeStream, nameText } from "../../pdf/streams";
import { defineOperation } from "../../platform/operation";
import { compressOperation, COMPRESSION_LEVELS, message } from "./operation";
import { recompressImage } from "./recompressImage";

const name = (value: string) => PDFName.of(value);

/** Compresses bytes again, or for the first time. The decoded data stays the same. */
function repack(context: PDFContext, stream: PDFRawStream): PDFRawStream | null {
  const { dict, contents } = stream;
  // XMP is kept readable for programs that search files for it.
  if (dict.has(name("F")) || nameText(resolve(context, dict.get(name("Type")))) === "Metadata") return null;
  const filter = resolve(context, dict.get(name("Filter")));
  const isFlate = nameText(filter) === "FlateDecode";
  if (filter && !isFlate) return null;
  let bytes = contents;
  if (isFlate) {
    try {
      // Without DecodeParms: a predictor's bytes stay encoded as they are.
      bytes = decodeStream(context, PDFRawStream.of(context.obj({ Filter: "FlateDecode" }), contents)).bytes;
    } catch {
      return null;
    }
  }
  const packed = zlibSync(bytes, { level: 9 });
  if (packed.length >= contents.length) return null;
  const replacement = dict.clone(context);
  replacement.set(name("Filter"), name("FlateDecode"));
  if (!isFlate) replacement.delete(name("DecodeParms"));
  return PDFRawStream.of(replacement, packed);
}

export default defineOperation(compressOperation, async ({ file, level, outputName }, context) => {
  context.progress({ phase: "loading", fraction: null, message: message("compress.reading") });
  const document = await loadPdf(file);
  const signed = isSigned(document);
  dropUnreachable(document);
  const settings = COMPRESSION_LEVELS[level];
  const objects = reachableObjects(document);

  if (settings) {
    const sizes = measureImages(document, objects.values());
    const masks = new Set(
      [...objects.values()].flatMap((object) =>
        object instanceof PDFStream
          ? ["SMask", "Mask"].map((key) => resolve(document.context, object.dict.get(name(key))))
          : []),
    );
    const images = [...objects].filter(([, object]) =>
      object instanceof PDFStream &&
      !masks.has(object) &&
      nameText(resolve(document.context, object.dict.get(name("Subtype")))) === "Image") as [Parameters<PDFContext["assign"]>[0], PDFStream][];
    for (const [index, [ref, image]] of images.entries()) {
      const smaller = await recompressImage(document.context, image, sizes.get(image), settings);
      if (smaller) {
        document.context.assign(ref, smaller);
        objects.set(ref, smaller);
      }
      context.progress({
        phase: "processing",
        fraction: (index + 1) / (images.length + 1),
        message: message("compress.images", { image: index + 1, total: images.length }),
      });
    }
  }

  context.progress({ phase: "processing", fraction: 1, message: message("compress.packing") });
  for (const [ref, object] of objects) {
    const packed = object instanceof PDFRawStream && repack(document.context, object);
    if (packed) document.context.assign(ref, packed);
  }

  const output = await savePdf(document, outputName, context);
  const [result] = output.files;
  if (result.blob.size >= file.blob.size) {
    return { files: [{ ...result, blob: file.blob }], warnings: [message("compress.not-smaller")] };
  }
  return { files: output.files, warnings: signed ? [message("compress.signature-invalid")] : [] };
});
