import { PDFArray, type PDFContext, PDFName, type PDFObject, type PDFPage, PDFStream } from "@cantoo/pdf-lib";

import { join, visitOperators } from "../../pdf/contentStream";
import { formatPages } from "../../pdf/copyWarnings";
import { loadPdf, savePdf } from "../../pdf/document";
import { resolve } from "../../pdf/pageResources";
import { eachPage, selectPages } from "../../pdf/pageSelection";
import { isSigned } from "../../pdf/signatures";
import { decodeStream, nameText } from "../../pdf/streams";
import type { JobOutput, OperationContext } from "../../platform/job";
import type { Message } from "../../platform/messages";
import { message, type PageColorsInput } from "./operation";

interface Blend {
  /** Combines the overlay with what the page shows below it. */
  readonly mode: "Color" | "Difference";
  /** Gray level of the overlay. */
  readonly gray: number;
  readonly progress: "page-colors.grayscale-progress" | "page-colors.invert-progress";
}

/** Has no look of its own on the page. */
const INVISIBLE_ANNOTATIONS = new Set(["Link", "Popup"]);

/** How many q and Q operators are missing for the content to end as it began. */
function missingOperators(context: PDFContext, streams: readonly PDFStream[]): { before: number; after: number } {
  let depth = 0;
  let lowest = 0;
  try {
    visitOperators(join(streams.map((stream) => decodeStream(context, stream).bytes), [10]), (operator) => {
      if (operator === "q") depth += 1;
      else if (operator === "Q") lowest = Math.min(lowest, (depth -= 1));
    });
  } catch {
    // Viewers stop at the damaged part as well; assume the usual case.
    return { before: 0, after: 0 };
  }
  return { before: -lowest, after: depth - lowest };
}

/**
 * Covers the page with one rectangle in a blend mode. Content below is not
 * rewritten, so text, links and structure stay as they are. PDFium, Poppler and
 * PDF.js draw it alike; white first, because blending needs opaque paper.
 */
function blendPage(page: PDFPage, { mode, gray }: Blend): void {
  const { node, doc: { context } } = page;
  const entry = node.get(PDFName.of("Contents"));
  const contents = resolve(context, entry);
  const parts: PDFObject[] =
    contents instanceof PDFArray ? contents.asArray() : contents instanceof PDFStream && entry ? [entry] : [];
  const streams = parts.map((part) => resolve(context, part)).filter((part) => part instanceof PDFStream);
  const missing = missingOperators(context, streams);
  const { x, y, width, height } = page.getMediaBox();
  const area = `${x} ${y} ${width} ${height} re f`;
  const state = node.newExtGState("PageColors", context.register(context.obj({ Type: "ExtGState", BM: mode, ca: 1 })));
  const add = (content: string) => context.register(context.stream(content));
  // A new array: pages can share the old one.
  node.set(PDFName.of("Contents"), context.obj([
    add(`q 1 g ${area} Q ${"q ".repeat(missing.before + 1)}\n`),
    ...parts,
    add(`\n${"Q ".repeat(missing.after + 1)}q ${state} gs ${gray} ${gray} ${gray} rg ${area} Q`),
  ]));
  node.set(PDFName.of("Group"), context.obj({ Type: "Group", S: "Transparency", CS: "DeviceRGB", I: true }));
}

function hasVisibleAnnotations({ node, doc: { context } }: PDFPage): boolean {
  return (node.Annots()?.asArray() ?? []).some((item) => {
    const annotation = resolve(context, item);
    const subtype = annotation && "get" in annotation
      ? nameText(resolve(context, (annotation as PDFPage["node"]).get(PDFName.of("Subtype"))))
      : undefined;
    return subtype !== undefined && !INVISIBLE_ANNOTATIONS.has(subtype);
  });
}

export async function blendPages(
  blend: Blend,
  { file, pages, outputName }: PageColorsInput,
  context: OperationContext,
): Promise<JobOutput> {
  const document = await loadPdf(file);
  const annotated: number[] = [];
  await eachPage(
    selectPages(pages, document.getPageCount()),
    context,
    (params) => message(blend.progress, params),
    async (index) => {
      const page = document.getPage(index);
      blendPage(page, blend);
      if (hasVisibleAnnotations(page)) annotated.push(index + 1);
    },
  );
  const warnings: Message[] = [];
  if (annotated.length) warnings.push(message("page-colors.annotations-kept", { pages: formatPages(annotated) }));
  if (isSigned(document)) warnings.push(message("page-colors.signature-invalid"));
  return { ...(await savePdf(document, outputName, context)), warnings };
}
