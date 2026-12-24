import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { expect, test } from "@playwright/test";
import { PDFDocument } from "@cantoo/pdf-lib";

import * as fixtures from "../fixtures";
import { needBinaries, validatePdf } from "./validate-pdf";

const run = promisify(execFile);

/** Runs a tool on the PDF written to a temporary directory; `%f` is the file, `%d` the directory. */
async function tool(bytes: Buffer, command: string, args: string[]): Promise<{ out: string; files: Record<string, Buffer> }> {
  needBinaries(command);
  const directory = await mkdtemp(join(tmpdir(), "fixture-"));
  try {
    const file = join(directory, "in.pdf");
    await writeFile(file, bytes);
    const { stdout } = await run(command, args.map((arg) => arg.replace("%f", file).replace("%d", directory)), {
      maxBuffer: 1 << 26,
    });
    const files: Record<string, Buffer> = {};
    for (const name of await readdir(directory)) {
      if (name !== "in.pdf") files[name] = await readFile(join(directory, name));
    }
    return { out: stdout, files };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const qdf = async (bytes: Buffer) =>
  (await tool(bytes, "qpdf", ["--qdf", "--object-streams=disable", "%f", "%d/q.pdf"])).files["q.pdf"].toString("latin1");

test("the same seed gives the same bytes, another seed gives other bytes", async () => {
  for (const make of [
    async (seed: number) => (await fixtures.textPdf({ pages: 2, seed })).bytes,
    async (seed: number) => (await fixtures.mixedGeometryPdf(seed)).bytes,
    async (seed: number) => (await fixtures.metadataPdf(seed)).bytes,
    async (seed: number) => (await fixtures.formPdf(seed)).bytes,
    async (seed: number) => (await fixtures.navigationPdf(seed)).bytes,
    async (seed: number) => (await fixtures.attachmentPdf(seed)).bytes,
    async (seed: number) => (await fixtures.activeContentPdf(seed)).bytes,
    async (seed: number) => (await fixtures.imagePdf(seed)).bytes,
    async (seed: number) => (await fixtures.colorPdf(seed)).bytes,
    async (seed: number) => (await fixtures.unembeddedFontPdf(seed)).bytes,
    async (seed: number) => (await fixtures.sensitivePdf(seed)).bytes,
  ]) {
    const first = await make(1);
    expect((await make(1)).equals(first)).toBe(true);
    expect((await make(2)).equals(first)).toBe(false);
  }
});

test("F01 has a unique token and size on every page", async () => {
  for (const pages of [1, 2, 5, 10]) {
    const fixture = await fixtures.textPdf({ pages });
    const report = await validatePdf(fixture.bytes);
    expect(report.pageCount).toBe(pages);
    report.pages.forEach((text, index) => expect(text).toContain(fixture.tokens[index]));
    expect(new Set(fixture.tokens).size).toBe(pages);
    expect(new Set(fixture.sizes.map((size) => size.width)).size).toBe(pages);
  }
});

test("F02 has mixed sizes, every rotation and offset boxes", async () => {
  const fixture = await fixtures.mixedGeometryPdf();
  await validatePdf(fixture.bytes);
  const pages = (await PDFDocument.load(fixture.bytes)).getPages();
  expect(pages.map((page) => page.getRotation().angle)).toEqual([0, 90, 180, 270]);
  expect(pages.map((page) => page.getMediaBox())).toEqual(fixture.pages.map((page) => page.mediaBox));
  expect(pages.map((page) => page.getCropBox())).toEqual(fixture.pages.map((page) => page.cropBox));
  expect(fixture.pages.some((page) => page.mediaBox.x !== 0)).toBe(true);
});

test("F04 damaged inputs fail qpdf --check", async () => {
  const damaged = await fixtures.damagedPdfs();
  expect(damaged.empty).toHaveLength(0);
  expect(damaged.wrongExtension.subarray(1, 4).toString()).toBe("PNG");
  for (const bytes of [damaged.truncated, damaged.badXref, damaged.garbage]) {
    await expect(validatePdf(bytes)).rejects.toThrow(/qpdf --check/);
  }
});

test("F05 covers user, owner-only, RC4, AES and permission variants", async () => {
  needBinaries("qpdf");
  const variants = await fixtures.encryptedPdfs();
  const show = async (name: keyof typeof variants) =>
    (await tool(variants[name].bytes, "qpdf", [`--password=${variants[name].ownerPassword}`, "--show-encryption", "%f"])).out;
  expect(await show("rc4")).toContain("R = 3");
  expect(await show("aes128")).toContain("stream encryption method: AESv2");
  expect(await show("aes256")).toContain("R = 6");
  expect(await show("restricted")).toContain("extract for any purpose: not allowed");
  await expect(validatePdf(variants.userPassword.bytes)).rejects.toThrow();
  expect((await validatePdf(variants.userPassword.bytes, { password: variants.userPassword.userPassword })).pageCount).toBe(2);
  expect((await validatePdf(variants.ownerOnly.bytes)).pageCount).toBe(2);
});

test("F07 carries Info, custom, Unicode and XMP metadata", async () => {
  const fixture = await fixtures.metadataPdf();
  await validatePdf(fixture.bytes);
  const info = (await tool(fixture.bytes, "pdfinfo", ["-custom", "-enc", "UTF-8", "%f"])).out;
  expect(info).toContain(fixture.title);
  expect(info).toContain(fixture.custom.value);
  expect((await tool(fixture.bytes, "pdfinfo", ["-meta", "%f"])).out).toContain(fixture.xmpToken);
});

test("F08 has every AcroForm field type with Vietnamese values", async () => {
  const fixture = await fixtures.formPdf();
  await validatePdf(fixture.bytes);
  const form = (await PDFDocument.load(fixture.bytes)).getForm();
  expect(form.getFields().map((field) => field.getName()).sort()).toEqual(Object.values(fixture.names).sort());
  expect(form.getTextField(fixture.names.text).getText()).toBe(fixture.value);
  expect(form.getTextField(fixture.names.required).isRequired()).toBe(true);
  expect(form.getCheckBox(fixture.names.checkbox).isChecked()).toBe(true);
  expect(await qdf(fixture.bytes)).toContain("/DV");
});

test("F09 has nested outlines, URI and internal links, and a comment", async () => {
  const fixture = await fixtures.navigationPdf();
  await validatePdf(fixture.bytes);
  const raw = await qdf(fixture.bytes);
  for (const marker of ["/Outlines", "/First", "/Subtype /Link", "/URI", "/Dest", "/Subtype /Text"]) {
    expect(raw).toContain(marker);
  }
  expect(raw).toContain(fixture.uri);
});

test("F10 attachments extract byte for byte, including hostile names", async () => {
  const fixture = await fixtures.attachmentPdf();
  await validatePdf(fixture.bytes);
  const list = (await tool(fixture.bytes, "pdfdetach", ["-list", "-enc", "UTF-8", "%f"])).out;
  expect(list).toContain(`${fixture.attachments.length} embedded files`);
  for (const [index, attachment] of fixture.attachments.entries()) {
    expect(list).toContain(attachment.name);
    const saved = await tool(fixture.bytes, "pdfdetach", ["-save", String(index + 1), "-o", "%d/saved", "%f"]);
    expect(saved.files.saved.equals(attachment.data)).toBe(true);
  }
  expect(fixture.attachments.map((attachment) => attachment.name)).toContain("../x");
});

test("F11 has active content and a recoverable earlier revision", async () => {
  const fixture = await fixtures.activeContentPdf();
  expect((await validatePdf(fixture.bytes)).pageCount).toBe(1);
  const raw = await qdf(fixture.bytes);
  for (const marker of ["/JavaScript", "/OpenAction", "/Launch", "/EmbeddedFile", "/OCProperties"]) {
    expect(raw).toContain(marker);
  }
  expect(raw).not.toContain(fixture.historyToken);
  expect(fixture.bytes.toString("latin1")).toContain(fixture.historyToken);
  expect(fixture.bytes.toString("latin1")).toContain("/Prev ");
});

test("F12 has DCT, Flate, alpha, CMYK, gray and one shared image", async () => {
  const fixture = await fixtures.imagePdf();
  await validatePdf(fixture.bytes);
  const rows = (await tool(fixture.bytes, "pdfimages", ["-list", "%f"])).out.split("\n").slice(2).filter(Boolean)
    .map((line) => line.trim().split(/\s+/));
  const column = (index: number) => rows.map((row) => row[index]);
  expect(column(2)).toContain("smask");
  expect(column(5)).toEqual(expect.arrayContaining(["rgb", "cmyk", "gray"]));
  expect(column(8)).toEqual(expect.arrayContaining(["jpeg", "image"]));
  const shared = rows.filter((row) => row[2] === "image").map((row) => `${row[0]}:${row[10]}`);
  expect(new Set(shared.map((entry) => entry.split(":")[1])).size).toBeLessThan(shared.length);
});

test("F13 renders non-gray pixels and keeps text", async () => {
  const fixture = await fixtures.colorPdf();
  expect((await validatePdf(fixture.bytes)).pages[0]).toContain(fixture.token);
  const { files } = await tool(fixture.bytes, "pdftoppm", ["-r", "18", "%f", "%d/page"]);
  const ppm = Object.values(files)[0];
  const pixels = ppm.subarray(ppm.indexOf("255\n") + 4);
  let colored = 0;
  for (let i = 0; i < pixels.length; i += 3) if (pixels[i] !== pixels[i + 1]) colored += 1;
  expect(colored).toBeGreaterThan(100);
});

test("F16 fonts are not embedded", async () => {
  const fixture = await fixtures.unembeddedFontPdf();
  await validatePdf(fixture.bytes);
  const rows = (await tool(fixture.bytes, "pdffonts", ["%f"])).out.split("\n").slice(2).filter(Boolean);
  expect(rows).toHaveLength(3);
  for (const row of rows) expect(row).toMatch(/\bno\s+no\s+no\b/);
  expect(rows.join()).toContain("NotARealFont");
});

test("F18 places the token in text, annotation, metadata, form, attachment and image", async () => {
  const fixture = await fixtures.sensitivePdf();
  expect((await validatePdf(fixture.bytes)).pages[0]).toContain(fixture.token);
  const document = await PDFDocument.load(fixture.bytes);
  expect(document.getSubject()).toContain(fixture.token);
  expect(document.getForm().getTextField("secret").getText()).toContain(fixture.token);
  const raw = await qdf(fixture.bytes);
  expect(raw).toContain(`/Contents (note ${fixture.token})`);
  const saved = await tool(fixture.bytes, "pdfdetach", ["-save", "1", "-o", "%d/saved", "%f"]);
  expect(saved.files.saved.toString()).toContain(fixture.token);
  expect((await tool(fixture.bytes, "pdfimages", ["-list", "%f"])).out.split("\n").filter(Boolean)).toHaveLength(3);
});

test("F19 images have the right formats and the browser decodes them", async ({ page }) => {
  const images = [
    { bytes: fixtures.makePng(8, 12), type: "image/png", size: [8, 12] },
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((orientation) => ({
      bytes: fixtures.jpegWithExif({ orientation }),
      type: "image/jpeg",
      size: orientation > 4 ? [16, 32] : [32, 16],
    })),
    { bytes: fixtures.cmykJpeg(), type: "image/jpeg", size: [32, 16] },
    { bytes: fixtures.makeWebp(9, 7), type: "image/webp", size: [9, 7] },
    { bytes: fixtures.makeBmp(9, 7), type: "image/bmp", size: [9, 7] },
    { bytes: fixtures.largePng(), type: "image/png", size: [5000, 4000] },
  ];
  expect(fixtures.jpegWithExif({ orientation: 6 }).includes(Buffer.from("Exif\0\0"))).toBe(true);
  for (const image of images) {
    const decoded = await page.evaluate(async ({ base64, type }) => {
      const blob = await (await fetch(`data:${type};base64,${base64}`)).blob();
      const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      return [bitmap.width, bitmap.height];
    }, { base64: image.bytes.toString("base64"), type: image.type });
    expect(decoded, `${image.type} ${image.size.join("x")}`).toEqual(image.size);
  }
});

test("F20 text inputs cover encodings, long lines and hostile markup", () => {
  const texts = fixtures.textInputs();
  expect(texts.utf8Bom.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
  expect(texts.utf16.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xfe]));
  expect(texts.crlf.toString()).toContain("\r\n");
  expect(texts.longLine.length).toBeGreaterThan(10_000);
  expect(texts.utf8.toString()).toContain("Tiếng Việt");
  expect(texts.markdown.toString()).toMatch(/<script>[\s\S]*<\/script>/);
  expect(texts.html.toString()).toContain("https://example.invalid/");
  expect(texts.svg.toString()).toContain("<script>");
});
