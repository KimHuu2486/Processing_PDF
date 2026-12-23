import DOMPurify from "dompurify";

import { JobError } from "../../platform/errors";
import { coreMessage } from "../../platform/messages";

export interface SvgImage {
  /** A PNG with the drawing's transparency. */
  readonly png: Blob;
  /** True if the file referred to something outside itself, which is left out. */
  readonly removedReferences: boolean;
}

/** Longest side in pixels: about 200 dpi on an A4 page. */
const RASTER_SIDE = 2400;
const DEFAULT_SIZE = { width: 300, height: 150 };
const PIXELS_PER_UNIT: Readonly<Record<string, number>> = {
  "": 1, px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6,
};
const EMBEDDED_IMAGE = /^data:image\/(?:png|jpeg|gif|webp);/i;

/** True if CSS could load something, including through escapes and imports. */
function refersOutside(css: string): boolean {
  if (/[\\]|@import|image-set|\bsrc\s*\(/i.test(css)) return true;
  return [...css.matchAll(/url\(\s*["']?\s*([^"')]*)/gi)].some(
    ([, target]) => !target.startsWith("#") && !EMBEDDED_IMAGE.test(target),
  );
}

/** Removes scripts, HTML content and everything that points outside the file. */
export function sanitizeSvg(source: string): { svg: SVGSVGElement; removedReferences: boolean } {
  let removedReferences = false;
  // Its own instance: hooks would otherwise apply to every use of the library.
  const purifier = DOMPurify(window);
  purifier.addHook("uponSanitizeAttribute", (_, attribute) => {
    const { attrName, attrValue } = attribute;
    const isReference = attrName === "href" || attrName === "xlink:href" || attrName === "src";
    const outside = isReference
      ? !attrValue.trim().startsWith("#") && !EMBEDDED_IMAGE.test(attrValue.trim())
      : refersOutside(attrValue) && /url|\\|image-set|src/i.test(attrValue);
    if (!outside) return;
    attribute.keepAttr = false;
    removedReferences = true;
  });
  purifier.addHook("uponSanitizeElement", (node) => {
    if (node.nodeName.toLowerCase() === "style" && refersOutside(node.textContent ?? "")) {
      node.textContent = "";
      removedReferences = true;
    }
  });
  const body = purifier.sanitize(source, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ["use"],
    RETURN_DOM: true,
  });
  const svg = body?.querySelector("svg");
  if (!svg) throw new JobError("unsupported-file", { message: coreMessage("core.input.image-corrupt") });
  return { svg, removedReferences };
}

function length(value: string | null): number | undefined {
  const match = /^\s*(\d*\.?\d+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(value ?? "");
  const unit = match && PIXELS_PER_UNIT[match[2].toLowerCase()];
  const pixels = unit ? Number(match[1]) * unit : 0;
  return pixels > 0 && Number.isFinite(pixels) ? pixels : undefined;
}

/** Size in CSS pixels, from the attributes or else from the viewBox. */
export function svgSize(svg: SVGSVGElement): { width: number; height: number } {
  const box = (svg.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const [boxWidth, boxHeight] = box.length === 4 && box[2] > 0 && box[3] > 0 ? box.slice(2) : [];
  const width = length(svg.getAttribute("width"));
  const height = length(svg.getAttribute("height"));
  if (width && height) return { width, height };
  if (!boxWidth || !boxHeight) return { width: width ?? DEFAULT_SIZE.width, height: height ?? DEFAULT_SIZE.height };
  if (width) return { width, height: (width * boxHeight) / boxWidth };
  if (height) return { width: (height * boxWidth) / boxHeight, height };
  return { width: boxWidth, height: boxHeight };
}

/**
 * Draws an SVG file as a PNG, which the images-to-pdf operation accepts. Runs on
 * the page, not in the worker: only a document can parse and draw SVG. Browsers
 * run no script and load nothing for an SVG in an <img>; sanitizing comes first
 * all the same. Fonts are the system's, because an <img> cannot use others.
 */
export async function svgToPng(file: Blob, signal?: AbortSignal): Promise<SvgImage> {
  const { svg, removedReferences } = sanitizeSvg(await file.text());
  signal?.throwIfAborted();
  const { width, height } = svgSize(svg);
  const scale = RASTER_SIDE / Math.max(width, height);
  const pixels = {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
  if (!svg.hasAttribute("viewBox")) svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", `${pixels.width}`);
  svg.setAttribute("height", `${pixels.height}`);
  const text = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  const canvas = document.createElement("canvas");
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new JobError("unsupported-file", { message: coreMessage("core.input.image-undecodable") }));
      image.src = url;
    });
    signal?.throwIfAborted();
    Object.assign(canvas, pixels);
    const context = canvas.getContext("2d");
    context?.drawImage(image, 0, 0, pixels.width, pixels.height);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!context || !png) throw new JobError("out-of-memory");
    return { png, removedReferences };
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}
