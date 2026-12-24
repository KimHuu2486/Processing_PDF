import { PDFArray, type PDFContext, PDFName, PDFRawStream, type PDFStream } from "@cantoo/pdf-lib";

import type { DisplaySize } from "../../pdf/imageSizes";
import { jpegHeader, withoutViewerHints } from "../../pdf/jpegHeader";
import { resolve } from "../../pdf/pageResources";
import { createCanvas, encodeCanvas, MAX_CANVAS_SIDE, POINTS_PER_INCH, releaseCanvas } from "../../pdf/render";
import { decodeStream, nameText, readNumber } from "../../pdf/streams";

export interface ImageSettings {
  readonly dpi: number;
  readonly quality: number;
}

const name = (value: string) => PDFName.of(value);
const MAX_PIXELS = 50_000_000;
/** Smaller images are icons and lines, where the loss shows and gains nothing. */
const MIN_BYTES = 4096;
/** Reducing by less than this blurs an image for next to nothing. */
const MIN_REDUCTION = 0.9;
/** A new image must be at least this much smaller to be worth its loss. */
const WORTHWHILE = 0.9;
/** Any of these changes how samples are read or shown. */
const UNSUPPORTED = ["ImageMask", "Mask", "Decode", "SMaskInData", "Alternates"];

/** Number of colour components, for spaces that a JPEG can keep. */
function components(context: PDFContext, stream: PDFStream): 1 | 3 | undefined {
  const space = resolve(context, stream.dict.get(name("ColorSpace")));
  const simple = nameText(space);
  if (simple === "DeviceRGB" || simple === "RGB") return 3;
  if (simple === "DeviceGray" || simple === "G") return 1;
  if (!(space instanceof PDFArray) || space.size() < 2) return undefined;
  const profile = resolve(context, space.get(1));
  // The result has three components, so a gray profile could not stay.
  return nameText(resolve(context, space.get(0))) === "ICCBased" &&
    profile &&
    "dict" in profile &&
    readNumber(context, (profile as PDFStream).dict, "N") === 3
    ? 3
    : undefined;
}

function hasMatte(context: PDFContext, stream: PDFStream): boolean {
  const mask = resolve(context, stream.dict.get(name("SMask")));
  return mask !== undefined && "dict" in mask && (mask as PDFStream).dict.has(name("Matte"));
}

/** The image's samples as stored, without any colour conversion. */
async function openPixels(
  context: PDFContext,
  stream: PDFStream,
  width: number,
  height: number,
  channels: 1 | 3,
): Promise<{ source: CanvasImageSource; close(): void } | null> {
  const { bytes, imageFilter, imageParameters } = decodeStream(context, stream);
  if (imageFilter) {
    if (!/^DCT/.test(imageFilter) || imageParameters?.has(name("ColorTransform"))) return null;
    const header = jpegHeader(bytes);
    if (header?.components !== channels || header.width !== width || header.height !== height) return null;
    // Exif could turn the image, and its own colour profile is not what PDF viewers use.
    const bitmap = await createImageBitmap(withoutViewerHints(bytes), { colorSpaceConversion: "none" });
    return { source: bitmap, close: () => bitmap.close() };
  }
  if (bytes.length < width * height * channels) return null;
  const { canvas, context: drawing } = createCanvas(width, height, { alpha: false });
  const pixels = drawing.createImageData(width, height);
  for (let index = 0, at = 0; index < width * height; index += 1, at += channels) {
    pixels.data[4 * index] = bytes[at];
    pixels.data[4 * index + 1] = bytes[at + (channels === 3 ? 1 : 0)];
    pixels.data[4 * index + 2] = bytes[at + (channels === 3 ? 2 : 0)];
    pixels.data[4 * index + 3] = 255;
  }
  drawing.putImageData(pixels, 0, 0);
  return { source: canvas, close: () => releaseCanvas(canvas) };
}

/** Halves step by step, because one large step skips pixels in some browsers. */
async function resizeToJpeg(
  source: CanvasImageSource,
  from: { width: number; height: number },
  to: { width: number; height: number },
  quality: number,
): Promise<Blob | null> {
  let current = { source, ...from };
  let owned: OffscreenCanvas | undefined;
  try {
    for (;;) {
      const width = Math.max(to.width, Math.ceil(current.width / 2));
      const height = Math.max(to.height, Math.ceil(current.height / 2));
      const { canvas, context } = createCanvas(width, height, { alpha: false });
      context.imageSmoothingQuality = "high";
      context.drawImage(current.source, 0, 0, current.width, current.height, 0, 0, width, height);
      if (owned) releaseCanvas(owned);
      owned = canvas;
      current = { source: canvas, width, height };
      if (width === to.width && height === to.height) return await encodeCanvas(canvas, "image/jpeg", quality);
    }
  } finally {
    if (owned) releaseCanvas(owned);
  }
}

/** Returns a smaller version of an image object, or null if it should stay as it is. */
export async function recompressImage(
  context: PDFContext,
  stream: PDFStream,
  shown: DisplaySize | undefined,
  { dpi, quality }: ImageSettings,
): Promise<PDFRawStream | null> {
  if (!(stream instanceof PDFRawStream) || stream.contents.length < MIN_BYTES) return null;
  const { dict } = stream;
  const width = readNumber(context, dict, "Width") ?? 0;
  const height = readNumber(context, dict, "Height") ?? 0;
  const channels = components(context, stream);
  if (
    !channels ||
    UNSUPPORTED.some((key) => dict.has(name(key))) ||
    readNumber(context, dict, "BitsPerComponent") !== 8 ||
    hasMatte(context, stream) ||
    width < 1 || height < 1 || Math.max(width, height) > MAX_CANVAS_SIDE || width * height > MAX_PIXELS
  ) return null;

  const needed = (points: number) => (points / POINTS_PER_INCH) * dpi;
  const scale = shown ? Math.max(needed(shown.width) / width, needed(shown.height) / height) : 1;
  const factor = scale < MIN_REDUCTION ? scale : 1;
  const target = {
    width: Math.max(1, Math.round(width * factor)),
    height: Math.max(1, Math.round(height * factor)),
  };
  let jpeg: Blob | null;
  try {
    const pixels = await openPixels(context, stream, width, height, channels);
    if (!pixels) return null;
    try {
      jpeg = await resizeToJpeg(pixels.source, { width, height }, target, quality);
    } finally {
      pixels.close();
    }
  } catch {
    // Damaged or unusual data stays exactly as it was.
    return null;
  }
  if (!jpeg || jpeg.size > stream.contents.length * WORTHWHILE) return null;
  const replacement = dict.clone(context);
  replacement.set(name("Width"), context.obj(target.width));
  replacement.set(name("Height"), context.obj(target.height));
  replacement.set(name("Filter"), name("DCTDecode"));
  replacement.delete(name("DecodeParms"));
  if (channels === 1) replacement.set(name("ColorSpace"), name("DeviceRGB"));
  return PDFRawStream.of(replacement, new Uint8Array(await jpeg.arrayBuffer()));
}
