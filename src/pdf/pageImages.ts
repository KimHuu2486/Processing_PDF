import { PDFArray, PDFDict, type PDFDocument, PDFName, type PDFObject, PDFStream } from "@cantoo/pdf-lib";

import { resolve, ResourceUsage } from "./pageResources";
import { decodeStream, nameText } from "./streams";

const name = (value: string) => PDFName.of(value);
const INLINE_IMAGE = /(?:^|[\s\]>)])BI\s*\/[^]{1,1000}?\sID\s/;

export interface PageImages {
  /** Image objects that the page draws, also inside forms, patterns and annotations. */
  readonly images: readonly PDFStream[];
  /** The page also has images written into its content, which are not objects. */
  readonly hasInlineImages: boolean;
}

/** Finds the images of a page. Create one finder per document. */
export function createImageFinder(document: PDFDocument): (pageIndex: number) => PageImages {
  const { context } = document;
  const usage = new ResourceUsage(context);
  const dictOf = (value: PDFObject | undefined) => {
    const object = resolve(context, value);
    return object instanceof PDFDict ? object : undefined;
  };

  function hasInline(streams: readonly PDFStream[]): boolean {
    return streams.some((stream) => {
      try {
        return INLINE_IMAGE.test(new TextDecoder("latin1").decode(decodeStream(context, stream).bytes));
      } catch {
        return false;
      }
    });
  }

  function appearances(annotations: PDFArray | undefined): PDFStream[] {
    return (annotations?.asArray() ?? []).flatMap((item) => {
      const normal = resolve(context, dictOf(dictOf(item)?.get(name("AP")))?.get(name("N")));
      const candidates = normal instanceof PDFDict ? normal.values().map((value) => resolve(context, value)) : [normal];
      return candidates.filter((value) => value instanceof PDFStream);
    });
  }

  return (pageIndex) => {
    const { node } = document.getPage(pageIndex);
    const images = new Set<PDFStream>();
    const seen = new Set<PDFStream>();
    const pending: PDFStream[] = [];
    let hasInlineImages = false;

    const collect = (resources: PDFDict, used: ReturnType<ResourceUsage["ofPage"]>) => {
      for (const category of ["XObject", "Pattern"] as const) {
        const group = dictOf(resources.get(name(category)));
        for (const key of used.entries.get(category) ?? []) {
          const object = resolve(context, group?.get(key));
          if (!(object instanceof PDFStream)) continue;
          if (category === "XObject" && nameText(resolve(context, object.dict.get(name("Subtype")))) === "Image") {
            images.add(object);
          } else pending.push(object);
        }
      }
    };

    const contents = resolve(context, node.get(name("Contents")));
    const streams = contents instanceof PDFArray ? contents.asArray().map((item) => resolve(context, item)) : [contents];
    hasInlineImages ||= hasInline(streams.filter((item) => item instanceof PDFStream));
    const own = appearances(node.Annots());
    const resources = dictOf(node.Resources());
    if (resources) collect(resources, usage.ofPage(node, resources, own));
    pending.push(...own);
    for (let owner = pending.pop(); owner; owner = pending.pop()) {
      if (seen.has(owner)) continue;
      seen.add(owner);
      hasInlineImages ||= hasInline([owner]);
      const nested = dictOf(owner.dict.get(name("Resources")));
      if (nested) collect(nested, usage.ofOwner(owner, nested));
    }
    return { images: [...images], hasInlineImages };
  };
}
