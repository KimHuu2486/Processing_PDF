import { readFile } from "node:fs/promises";

import fontkit from "@cantoo/fontkit";
import { PDFDocument, PDFHexString, PDFName, type PDFPage, PDFString, rgb } from "@cantoo/pdf-lib";

import { encodeJpeg } from "./jpeg";
import { random } from "./random";

export interface LongDocument {
  pages?: number;
  /** Pages with other proportions, by zero-based index. */
  sizes?: Readonly<Record<number, [number, number]>>;
  /** Weight of the photo on each page, in megabytes for the whole file. */
  megabytes?: number;
}

const A4: [number, number] = [595.28, 841.89];

/**
 * F23: a Vietnamese document with an embedded font. Every page has its number, a common phrase and
 * lines of text. Page 1 links to page 3 and to the web, and there are nested bookmarks.
 */
export async function longDocumentPdf({ pages = 5, sizes = {}, megabytes = 0 }: LongDocument = {}): Promise<Buffer> {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.registerFontkit(fontkit);
  const font = await document.embedFont(await readFile("src/pdf/fonts/BeVietnamPro-Regular.ttf"), { subset: true });
  const next = random(1);
  const list: PDFPage[] = [];
  for (let index = 0; index < pages; index++) {
    const page = document.addPage(sizes[index] ?? A4);
    const top = page.getHeight() - 72;
    page.drawText(`Hợp đồng số ${index + 1}`, { x: 56, y: top, size: 24, font });
    page.drawText("Cộng hòa xã hội chủ nghĩa Việt Nam", { x: 56, y: top - 32, size: 13, font });
    const isShort = page.getHeight() < 500;
    for (let line = 0; line < (isShort ? 8 : 26); line++) {
      page.drawText(`${line + 1}. Bên A đồng ý thanh toán cho bên B theo tiến độ đã thỏa thuận.`, {
        x: 56, y: top - 64 - line * 22, size: 12, font, color: rgb(0.2, 0.2, 0.22),
      });
    }
    if (megabytes > 0) {
      // Noise takes about 4.7 bytes for each block of 8 by 8 pixels.
      const side = Math.round(Math.sqrt((megabytes * 1e6) / pages / 4.7)) * 8;
      const jpeg = encodeJpeg(side, side, 3, () => [next() * 256, next() * 256, next() * 256].map(Math.floor) as [number, number, number]);
      page.drawImage(await document.embedJpg(jpeg), { x: 380, y: 20, width: 90, height: 90 });
    }
    list.push(page);
  }

  const { context } = document;
  const link = (rect: number[], action: Record<string, unknown>) =>
    list[0].node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, ...action } as never)));
  const top = list[0].getHeight() - 80;
  link([56, top, 300, top + 32], { Dest: [list[Math.min(2, pages - 1)].ref, PDFName.of("Fit")] });
  link([56, top - 32, 300, top - 8], { A: { S: "URI", URI: PDFString.of("https://example.invalid/hop-dong?so=1") } });
  link([56, top - 56, 300, top - 34], { A: { S: "JavaScript", JS: PDFString.of("window.__pwned = true") } });

  const [root, parent, child, last] = [context.nextRef(), context.nextRef(), context.nextRef(), context.nextRef()];
  const title = (text: string) => PDFHexString.fromText(text);
  context.assign(root, context.obj({ Type: "Outlines", First: parent, Last: last, Count: 2 }));
  context.assign(parent, context.obj({ Title: title("Chương 1: Điều khoản chung"), Parent: root, Next: last, First: child, Last: child, Count: -1, Dest: [list[0].ref, PDFName.of("Fit")] } as never));
  context.assign(child, context.obj({ Title: title("Mục 1.1: Định nghĩa"), Parent: parent, Dest: [list[Math.min(1, pages - 1)].ref, PDFName.of("Fit")] } as never));
  context.assign(last, context.obj({ Title: title("Phụ lục"), Parent: root, Prev: parent, Dest: [list[pages - 1].ref, PDFName.of("Fit")] } as never));
  document.catalog.set(PDFName.of("Outlines"), root);
  return Buffer.from(await document.save());
}
