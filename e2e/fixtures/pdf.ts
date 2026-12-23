// Deterministic PDF fixtures. No dates are written, so a seed fixes the bytes.
import { deflateSync } from "node:zlib";

import {
  concatTransformationMatrix,
  degrees,
  drawObject,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  type PDFPage,
  type PDFRef,
  PDFString,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  StandardFonts,
} from "@cantoo/pdf-lib";

import { cmykJpeg, encodeJpeg } from "./jpeg";
import { hex, random } from "./random";

const create = () => PDFDocument.create({ updateMetadata: false });
const bytesOf = async (document: PDFDocument, options = {}) => Buffer.from(await document.save(options));

/** The plain fixture used across specs: page i is (420+10i) x (595+10i) pt. */
export async function makePdf(pageCount = 3): Promise<Buffer> {
  const document = await PDFDocument.create();
  for (let index = 0; index < pageCount; index += 1) {
    const page = document.addPage([420 + index * 10, 595 + index * 10]);
    page.drawText(`Trang thu ${index + 1}`, { x: 36, y: page.getHeight() - 54, size: 18, color: rgb(0.15, 0.18, 0.24) });
  }
  return Buffer.from(await document.save());
}

/** F01: N pages, each with a unique text token and size. */
export async function textPdf({ pages = 3, seed = 1 }: { pages?: number; seed?: number } = {}) {
  const document = await create();
  const tokens: string[] = [];
  const sizes: { width: number; height: number }[] = [];
  for (let index = 0; index < pages; index += 1) {
    const size = { width: 400 + index * 10, height: 600 + index * 10 };
    const token = `F01-p${index + 1}-${hex(seed, index)}`;
    document.addPage([size.width, size.height]).drawText(token, { x: 36, y: 500, size: 18 });
    tokens.push(token);
    sizes.push(size);
  }
  return { bytes: await bytesOf(document), tokens, sizes };
}

/** F02: mixed sizes, every /Rotate value, offset MediaBox and CropBox. */
export async function mixedGeometryPdf(seed = 1) {
  const next = random(seed);
  const document = await create();
  const pages = [0, 90, 180, 270].map((rotate, index) => {
    const offset = index * 25;
    const width = 300 + Math.floor(next() * 300);
    const height = 500 + Math.floor(next() * 300);
    const mediaBox = { x: offset, y: offset, width, height };
    const cropBox = { x: offset + 10, y: offset + 20, width: width - 30, height: height - 50 };
    const page = document.addPage([width, height]);
    page.setMediaBox(mediaBox.x, mediaBox.y, width, height);
    page.setCropBox(cropBox.x, cropBox.y, cropBox.width, cropBox.height);
    page.setRotation(degrees(rotate));
    page.drawText(`F02-${index + 1}`, { x: offset + 40, y: offset + 60, size: 14 });
    return { rotate, mediaBox, cropBox };
  });
  return { bytes: await bytesOf(document), pages };
}

/** F07: Info dictionary with Unicode and a custom key, plus an XMP stream. */
export async function metadataPdf(seed = 1) {
  const document = await create();
  document.addPage([420, 595]).drawText("F07", { x: 40, y: 500 });
  const title = `Báo cáo nội bộ ${hex(seed)}`;
  const xmpToken = `XMP-${hex(seed, 1)}`;
  const custom = { key: "Department", value: `Phòng kế toán ${hex(seed, 2)}` };
  document.setTitle(title);
  document.setAuthor("Nguyễn Văn Á");
  const info = document.context.lookup(document.context.trailerInfo.Info, PDFDict);
  info.set(PDFName.of(custom.key), PDFHexString.fromText(custom.value));
  const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" dc:identifier="${xmpToken}"/></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  document.catalog.set(
    PDFName.of("Metadata"),
    document.context.register(document.context.stream(Buffer.from(xmp, "utf8"), { Type: "Metadata", Subtype: "XML" })),
  );
  return { bytes: await bytesOf(document), title, custom, xmpToken };
}

/** F08: every AcroForm field type, defaults, a required field and Vietnamese values. */
export async function formPdf(seed = 1) {
  const document = await create();
  const page = document.addPage([420, 595]);
  const form = document.getForm();
  const names = { text: "hoTen", required: "batBuoc", checkbox: "dongY", radio: "gioiTinh", dropdown: "tinh", list: "mon" };
  const value = `Trần Thị Ánh ${hex(seed)}`;
  const at = (row: number) => ({ x: 40, y: 520 - row * 50, width: 200, height: 24 });
  const text = form.createTextField(names.text);
  text.addToPage(page, at(0));
  const required = form.createTextField(names.required);
  required.enableRequired();
  required.addToPage(page, at(1));
  const checkbox = form.createCheckBox(names.checkbox);
  checkbox.addToPage(page, { ...at(2), width: 24 });
  checkbox.check();
  const radio = form.createRadioGroup(names.radio);
  radio.addOptionToPage("nam", page, { ...at(3), width: 24 });
  radio.addOptionToPage("nu", page, { ...at(3), x: 80, width: 24 });
  radio.select("nu");
  const dropdown = form.createDropdown(names.dropdown);
  dropdown.addOptions(["Hue", "Ha Noi"]);
  dropdown.addToPage(page, at(4));
  const list = form.createOptionList(names.list);
  list.addOptions(["Toan", "Van"]);
  list.addToPage(page, { ...at(6), height: 60 });
  // Values are written directly: the standard fonts cannot draw Vietnamese.
  for (const [field, fieldValue] of [[text, value], [required, "Đà Nẵng"]] as const) {
    field.acroField.dict.set(PDFName.of("V"), PDFHexString.fromText(fieldValue));
    field.acroField.dict.set(PDFName.of("DV"), PDFHexString.fromText(fieldValue));
  }
  form.acroForm.dict.set(PDFName.of("NeedAppearances"), document.context.obj(true));
  return { bytes: await bytesOf(document, { updateFieldAppearances: false }), names, value };
}

function addAnnotation(page: PDFPage, annotation: Record<string, unknown>): void {
  const context = page.doc.context;
  const ref = context.register(context.obj({ Type: "Annot", Rect: [40, 40, 200, 60], ...annotation } as never));
  page.node.addAnnot(ref);
}

/** F09: nested outlines, URI and internal links, and a text comment. */
export async function navigationPdf(seed = 1) {
  const document = await create();
  const pages = [1, 2, 3].map((number) => {
    const page = document.addPage([420, 595]);
    page.drawText(`F09 ${number}`, { x: 40, y: 500 });
    return page;
  });
  const { context } = document;
  const uri = `https://example.invalid/${hex(seed)}`;
  addAnnotation(pages[0], { Subtype: "Link", A: { S: "URI", URI: PDFString.of(uri) } });
  addAnnotation(pages[0], { Subtype: "Link", Rect: [40, 80, 200, 100], Dest: [pages[2].ref, "Fit"] });
  addAnnotation(pages[1], { Subtype: "Text", Contents: PDFHexString.fromText(`Ghi chú ${hex(seed, 1)}`) });
  const root = context.nextRef();
  const parent = context.nextRef();
  const child = context.nextRef();
  const outline = (ref: PDFRef, title: string, up: PDFRef, page: PDFPage, extra: Record<string, unknown> = {}) =>
    context.assign(ref, context.obj({ Title: PDFHexString.fromText(title), Parent: up, Dest: [page.ref, "Fit"], ...extra } as never));
  context.assign(root, context.obj({ Type: "Outlines", First: parent, Last: parent, Count: 2 }));
  outline(parent, "Chương 1", root, pages[0], { First: child, Last: child, Count: 1 });
  outline(child, "Mục 1.1", parent, pages[1]);
  document.catalog.set(PDFName.of("Outlines"), root);
  return { bytes: await bytesOf(document), uri };
}

/** F10: text, binary, Unicode-named and path-like-named attachments. */
export async function attachmentPdf(seed = 1) {
  const next = random(seed);
  const attachments = [
    { name: "ghi-chu.txt", data: Buffer.from(`Ghi chú ${hex(seed)}`, "utf8") },
    { name: "blob.bin", data: Buffer.from(Array.from({ length: 2048 }, () => Math.floor(next() * 256))) },
    { name: "Báo cáo quý 4.csv", data: Buffer.from("a,b\n=1+1,2\n") },
    { name: "../x", data: Buffer.from(`escape ${hex(seed, 1)}`) },
  ];
  // A PDF name tree must be sorted by key and pdf-lib keeps insertion order.
  attachments.sort((a, b) => (a.name < b.name ? -1 : 1));
  const document = await create();
  document.addPage([420, 595]).drawText("F10", { x: 40, y: 500 });
  for (const attachment of attachments) await document.attach(attachment.data, attachment.name);
  return { bytes: await bytesOf(document), attachments };
}

/** Appends an incremental update that retitles the document, keeping the old revision. */
function appendRevision(document: PDFDocument, original: Buffer, title: string): Buffer {
  const info = document.context.trailerInfo.Info as PDFRef;
  const root = document.context.trailerInfo.Root as PDFRef;
  const previous = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(original.toString("latin1"))![1]);
  const object = Buffer.from(`\n${info.objectNumber} 0 obj\n<< /Title (${title}) >>\nendobj\n`, "latin1");
  const offset = String(original.length + 1).padStart(10, "0");
  const xrefAt = original.length + object.length;
  const trailer = `xref\n0 1\n0000000000 65535 f \n${info.objectNumber} 1\n${offset} 00000 n \ntrailer\n<< /Size ${document.context.largestObjectNumber + 1} /Root ${root.objectNumber} 0 R /Info ${info.objectNumber} 0 R /Prev ${previous} >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.concat([original, object, Buffer.from(trailer, "latin1")]);
}

/** F11: JavaScript, OpenAction, Launch, an embedded file, a hidden layer and an old revision. */
export async function activeContentPdf(seed = 1) {
  const document = await create();
  const page = document.addPage([420, 595]);
  page.drawText("F11", { x: 40, y: 500 });
  const { context } = document;
  const script = context.register(context.obj({ S: "JavaScript", JS: PDFString.of(`app.alert('${hex(seed)}')`) }));
  document.catalog.set(PDFName.of("OpenAction"), script);
  document.catalog.set(
    PDFName.of("Names"),
    context.obj({ JavaScript: { Names: [PDFString.of("init"), script] } }),
  );
  addAnnotation(page, { Subtype: "Link", A: { S: "Launch", F: PDFString.of("calc.exe") } });
  const layer = context.register(context.obj({ Type: "OCG", Name: PDFString.of("hidden") }));
  document.catalog.set(PDFName.of("OCProperties"), context.obj({ OCGs: [layer], D: { OFF: [layer] } }));
  await document.attach(Buffer.from(`payload ${hex(seed, 1)}`), "payload.txt");
  const historyToken = `OLDTITLE-${hex(seed, 2)}`;
  document.setTitle(historyToken);
  // A literal string keeps the superseded title findable in the raw bytes.
  context.lookup(context.trailerInfo.Info, PDFDict).set(PDFName.of("Title"), PDFString.of(historyToken));
  const original = await bytesOf(document, { useObjectStreams: false });
  return { bytes: appendRevision(document, original, "revised"), historyToken };
}

function addImage(page: PDFPage, ref: PDFRef, x: number, y: number, width: number, height: number): void {
  const name = page.node.newXObject("Im", ref);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(width, 0, 0, height, x, y), drawObject(name), popGraphicsState());
}

function imageObject(
  document: PDFDocument,
  data: Uint8Array,
  width: number,
  height: number,
  colorSpace: string,
  filter: "DCTDecode" | "FlateDecode",
  extra: Record<string, unknown> = {},
): PDFRef {
  const dictionary = { Type: "XObject", Subtype: "Image", Width: width, Height: height, ColorSpace: colorSpace, BitsPerComponent: 8, Filter: filter, ...extra };
  return document.context.register(document.context.stream(data, dictionary as never));
}

/** F12: DCT, Flate, alpha, CMYK and grayscale images; one is shared by both pages. */
export async function imagePdf(seed = 1) {
  const next = random(seed);
  const shade = Math.floor(next() * 200);
  const document = await create();
  const pages = [document.addPage([420, 595]), document.addPage([420, 595])];
  const rgbPixels = Uint8Array.from({ length: 16 * 16 * 3 }, () => Math.floor(next() * 256));
  const gray = Uint8Array.from({ length: 16 * 16 }, (_, index) => (index + shade) % 256);
  const mask = imageObject(document, deflateSync(gray), 16, 16, "DeviceGray", "FlateDecode");
  const images = [
    imageObject(document, encodeJpeg(16, 16, 3, () => [shade, 100, 200]), 16, 16, "DeviceRGB", "DCTDecode"),
    imageObject(document, deflateSync(rgbPixels), 16, 16, "DeviceRGB", "FlateDecode"),
    imageObject(document, deflateSync(rgbPixels), 16, 16, "DeviceRGB", "FlateDecode", { SMask: mask }),
    imageObject(document, cmykJpeg(16, 16), 16, 16, "DeviceCMYK", "DCTDecode", { Decode: [1, 0, 1, 0, 1, 0, 1, 0] }),
    imageObject(document, deflateSync(gray), 16, 16, "DeviceGray", "FlateDecode"),
  ];
  images.forEach((ref, index) => addImage(pages[0], ref, 40, 40 + index * 100, 80, 80));
  addImage(pages[1], images[1], 40, 40, 80, 80);
  return { bytes: await bytesOf(document) };
}

/** F13: coloured vectors and text for grayscale, invert and compare checks. */
export async function colorPdf(seed = 1) {
  const next = random(seed);
  const document = await create();
  const page = document.addPage([420, 595]);
  for (const [index, color] of [rgb(1, 0, 0), rgb(0, 0.6, 0.2), rgb(0, 0.2, 1)].entries()) {
    page.drawRectangle({ x: 40 + index * 110, y: 200 + Math.floor(next() * 100), width: 90, height: 120, color });
  }
  const token = `F13-${hex(seed)}`;
  page.drawText(token, { x: 40, y: 500, size: 18, color: rgb(0.6, 0, 0.6) });
  return { bytes: await bytesOf(document), token };
}

/** One page with a photo that has far more pixels than its size on the page needs. */
export async function photoPdf(seed = 1): Promise<Buffer> {
  const document = await create();
  const next = random(seed);
  const shades = Array.from({ length: 997 }, () => next() * 255);
  const photo = await document.embedJpg(
    encodeJpeg(1600, 1200, 3, (x, y) => [0, 1, 2].map((channel) => shades[(x * 7 + y * 31 + channel * 101) % 997])),
  );
  document.addPage([595, 842]).drawImage(photo, { x: 72, y: 500, width: 240, height: 180 });
  return bytesOf(document);
}

/** Pages full of text lines, each page turned by its own angle in degrees. */
export async function tiltedPdf(angles: number[]): Promise<Buffer> {
  const document = await create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (const angle of angles) {
    const page = document.addPage([595, 842]);
    const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
    for (let line = 0; line < 30; line += 1) {
      const down = 330 - line * 22;
      page.drawText("The quick brown fox jumps over the lazy dog and runs away", {
        x: 297 - 200 * cos - down * sin,
        y: 421 - 200 * sin + down * cos,
        size: 14,
        font,
        rotate: degrees(angle),
      });
    }
  }
  return bytesOf(document);
}

/** One table with drawn lines around its cells. */
export async function tablePdf(rows: string[][]): Promise<Buffer> {
  const document = await create();
  const page = document.addPage([595, 842]);
  const [left, top, width, height] = [60, 760, 140, 28];
  rows.forEach((row, line) =>
    row.forEach((text, column) => {
      const [x, y] = [left + column * width, top - (line + 1) * height];
      page.drawRectangle({ x, y, width, height, borderWidth: 1, borderColor: rgb(0, 0, 0) });
      page.drawText(text, { x: x + 8, y: y + 9, size: 12 });
    }),
  );
  return bytesOf(document);
}

/** F16: standard and unknown fonts referenced without an embedded font program. */
export async function unembeddedFontPdf(seed = 1) {
  const document = await create();
  const page = document.addPage([420, 595]);
  const { context } = document;
  const descriptor = context.register(
    context.obj({ Type: "FontDescriptor", FontName: "NotARealFont-Regular", Flags: 32, FontBBox: [0, -200, 1000, 900], ItalicAngle: 0, Ascent: 900, Descent: -200, CapHeight: 700, StemV: 80 }),
  );
  const fonts = [
    { Type: "Font", Subtype: "Type1", BaseFont: StandardFonts.Helvetica },
    { Type: "Font", Subtype: "Type1", BaseFont: StandardFonts.TimesRoman },
    { Type: "Font", Subtype: "TrueType", BaseFont: "NotARealFont-Regular", FirstChar: 32, LastChar: 126, Widths: new Array<number>(95).fill(500), FontDescriptor: descriptor, Encoding: "WinAnsiEncoding" },
  ];
  const text = fonts.map((font, index) => {
    const name = page.node.newFontDictionary(`F${index}`, context.register(context.obj(font as never)));
    return `BT ${name.toString()} 18 Tf 40 ${500 - index * 40} Td (F16 ${hex(seed, index)}) Tj ET`;
  });
  page.node.addContentStream(context.register(context.stream(text.join("\n"))));
  return { bytes: await bytesOf(document) };
}

const GLYPHS: Record<string, string> = {
  S: "01111 10000 10000 01110 00001 00001 11110", E: "11111 10000 10000 11110 10000 10000 11111",
  C: "01111 10000 10000 10000 10000 10000 01111", R: "11110 10001 10001 11110 10100 10010 10001",
  T: "11111 00100 00100 00100 00100 00100 00100", "0": "01110 10011 10101 10101 10101 11001 01110",
  "1": "00100 01100 00100 00100 00100 00100 01110", "2": "01110 10001 00001 00110 01000 10000 11111",
  "3": "11110 00001 00001 01110 00001 00001 11110", "4": "00010 00110 01010 10010 11111 00010 00010",
  "5": "11111 10000 11110 00001 00001 10001 01110", "6": "00110 01000 10000 11110 10001 10001 01110",
  "7": "11111 00001 00010 00100 01000 01000 01000", "8": "01110 10001 10001 01110 10001 10001 01110",
  "9": "01110 10001 10001 01111 00001 00010 01100",
};

/** F18: one secret token in text, annotation, metadata, form value, attachment and image pixels. */
export async function sensitivePdf(seed = 1) {
  const token = `SECRET${String(Math.floor(random(seed)() * 1e6)).padStart(6, "0")}`;
  const document = await create();
  const page = document.addPage([420, 595]);
  page.drawText(token, { x: 40, y: 500, size: 18 });
  addAnnotation(page, { Subtype: "Text", Contents: PDFString.of(`note ${token}`) });
  document.setSubject(`subject ${token}`);
  const field = document.getForm().createTextField("secret");
  field.setText(token);
  field.addToPage(page, { x: 40, y: 400, width: 200, height: 24 });
  await document.attach(Buffer.from(`attached ${token}`), "secret.txt");
  const width = token.length * 6 + 1;
  const pixels = new Uint8Array(width * 9).fill(255);
  [...token].forEach((character, index) => {
    GLYPHS[character].split(" ").forEach((row, y) => {
      [...row].forEach((bit, x) => {
        if (bit === "1") pixels[(y + 1) * width + index * 6 + x + 1] = 0;
      });
    });
  });
  addImage(page, imageObject(document, deflateSync(pixels), width, 9, "DeviceGray", "FlateDecode"), 40, 300, width * 4, 36);
  return { bytes: await bytesOf(document), token };
}
