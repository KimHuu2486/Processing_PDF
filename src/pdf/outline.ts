import { type PDFDict, type PDFDocument, PDFHexString, PDFName, type PDFRef } from "@cantoo/pdf-lib";

export interface OutlineEntry {
  readonly title: string;
  /** 1 for the top level. A skipped level counts as one step. */
  readonly level: number;
  readonly page: PDFRef;
  /** Where the entry starts on the page, in points from the bottom. */
  readonly top: number;
}

interface Item {
  readonly ref: PDFRef;
  readonly dict: PDFDict;
  readonly level: number;
  readonly children: Item[];
}

/** Gives a new document its bookmarks, all expanded. */
export function setOutline(document: PDFDocument, entries: readonly OutlineEntry[]): void {
  if (entries.length === 0) return;
  const { context } = document;
  const name = (value: string) => PDFName.of(value);
  const createItem = (dict: PDFDict, level: number): Item => ({ ref: context.register(dict), dict, level, children: [] });
  const root = createItem(context.obj({ Type: "Outlines" }), 0);
  const open = [root];
  for (const { title, level, page, top } of entries) {
    while (open.length > 1 && open[open.length - 1].level >= level) open.pop();
    const dict = context.obj({ Title: PDFHexString.fromText(title), Dest: [page, "XYZ", null, top, null] });
    const item = createItem(dict, level);
    open[open.length - 1].children.push(item);
    open.push(item);
  }
  /** Returns the number of entries below an item. */
  const link = ({ ref, dict, children }: Item): number => {
    if (children.length === 0) return 0;
    let count = children.length;
    children.forEach((child, index) => {
      child.dict.set(name("Parent"), ref);
      if (index > 0) child.dict.set(name("Prev"), children[index - 1].ref);
      if (index < children.length - 1) child.dict.set(name("Next"), children[index + 1].ref);
      count += link(child);
    });
    dict.set(name("First"), children[0].ref);
    dict.set(name("Last"), children[children.length - 1].ref);
    dict.set(name("Count"), context.obj(count));
    return count;
  };
  link(root);
  document.catalog.set(name("Outlines"), root.ref);
}
