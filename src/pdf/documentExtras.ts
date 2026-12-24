import { PDFDict, type PDFDocument, PDFHexString, PDFName, PDFString } from "@cantoo/pdf-lib";

import type { Message } from "../platform/messages";
import { coreMessage } from "../platform/messages";
import { addAttachments, hasAttachments, readAttachments } from "./attachments";
import { mapBookmarks, readBookmarks, writeBookmarks } from "./bookmarks";
import type { Bookmark } from "./bookmarkTree";
import { resolve } from "./pageResources";

/** What belongs to a document rather than to its pages. */
export interface DocumentExtras {
  readonly source: PDFDocument;
  readonly bookmarks: readonly Bookmark[];
  readonly hasAttachments: boolean;
  readonly hasPageLabels: boolean;
  readonly hasLayers: boolean;
}

export function readExtras(source: PDFDocument): DocumentExtras {
  const has = (key: string) => resolve(source.context, source.catalog.get(PDFName.of(key))) !== undefined;
  return {
    source,
    bookmarks: readBookmarks(source),
    // Notes with files belong to their page and are copied with it.
    hasAttachments: hasAttachments(source, "document"),
    hasPageLabels: has("PageLabels"),
    hasLayers: has("OCProperties"),
  };
}

/** Title, author and other text details. */
function copyDetails(source: PDFDocument, target: PDFDocument): void {
  const info = resolve(source.context, source.context.trailerInfo.Info);
  if (!(info instanceof PDFDict)) return;
  const copy = target.context.obj({});
  for (const [key, value] of info.entries()) {
    const text = resolve(source.context, value);
    if (text instanceof PDFString || text instanceof PDFHexString) copy.set(key, text.clone());
  }
  target.context.trailerInfo.Info = target.context.register(copy);
}

export interface CopiedPart {
  readonly extras: DocumentExtras;
  /** From source page to result page, both zero-based. */
  readonly pageMap: ReadonlyMap<number, number>;
}

/**
 * Restores what copying pages leaves behind, after the pages were added to
 * `target`. Returns a message for each thing that is still missing.
 */
export function restoreExtras(
  target: PDFDocument,
  parts: readonly CopiedPart[],
  { attachments }: { attachments: "keep" | "drop" },
): Message[] {
  const warnings: Message[] = [];
  const mapped = parts.map(({ extras, pageMap }) => mapBookmarks(extras.bookmarks, pageMap));
  writeBookmarks(target, mapped.flatMap(({ bookmarks }) => bookmarks));
  if (mapped.some(({ removed }) => removed)) warnings.push(coreMessage("core.copy.bookmarks-removed"));

  if (attachments === "keep") {
    for (const { extras } of parts) {
      if (extras.hasAttachments) addAttachments(target, readAttachments(extras.source, "document"));
    }
  } else if (parts.some(({ extras }) => extras.hasAttachments)) {
    warnings.push(coreMessage("core.copy.attachments-removed"));
  }
  if (parts.some(({ extras }) => extras.hasPageLabels)) warnings.push(coreMessage("core.copy.page-labels-removed"));
  if (parts.some(({ extras }) => extras.hasLayers)) warnings.push(coreMessage("core.copy.layers-removed"));
  if (parts.length === 1) copyDetails(parts[0].extras.source, target);
  return warnings;
}
