// Reads produced PDFs with qpdf and poppler, independent of the library that wrote them.
// Tests that import this need `// @vitest-environment node`.
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import type { JobOutput } from "../platform/job";

const execute = promisify(execFile);

export async function outputBytes(output: JobOutput, index = 0): Promise<Uint8Array> {
  return new Uint8Array(await output.files[index].blob.arrayBuffer());
}

async function withFile<T>(bytes: Uint8Array, read: (file: string, directory: string) => Promise<T>): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), "pdf-test-"));
  try {
    const file = join(directory, "file.pdf");
    await writeFile(file, bytes);
    return await read(file, directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function run(binary: string, args: string[]): Promise<string> {
  try {
    return (await execute(binary, args, { maxBuffer: 1 << 28 })).stdout;
  } catch (error) {
    const { stdout = "", stderr = "", message } = error as { stdout?: string; stderr?: string; message: string };
    throw new Error(`${binary}: ${stdout}${stderr}${message}`, { cause: error });
  }
}

export interface PageBox {
  /** Left, bottom, right, top. */
  readonly crop: number[];
  readonly media: number[];
  readonly rotation: number;
}

/** Fails unless `qpdf --check` passes without warnings. */
export function inspectPdf(bytes: Uint8Array) {
  return withFile(bytes, async (file) => {
    await run("qpdf", ["--check", file]);
    const count = Number(/^Pages:\s+(\d+)/m.exec(await run("pdfinfo", [file]))?.[1]);
    const [text, info] = await Promise.all([
      run("pdftotext", ["-enc", "UTF-8", "-layout", file, "-"]),
      run("pdfinfo", ["-box", "-l", String(count), file]),
    ]);
    const numbers = (name: string) =>
      [...info.matchAll(new RegExp(`^Page\\s+\\d+ ${name}:\\s+(.*)$`, "gm"))].map((match) =>
        match[1].trim().split(/\s+/).map(Number),
      );
    const [crop, media, rotation] = [numbers("CropBox"), numbers("MediaBox"), numbers("rot")];
    return {
      pageCount: count,
      /** Text of each page, trimmed. */
      pages: text.split("\f").slice(0, count).map((page) => page.trim()),
      boxes: crop.map((box, index): PageBox => ({ crop: box, media: media[index], rotation: rotation[index][0] })),
      info,
    };
  });
}

/** The whole file with every stream decoded, for "these bytes are gone" checks. */
export function decodedPdf(bytes: Uint8Array): Promise<string> {
  return withFile(bytes, async (file, directory) => {
    const target = join(directory, "decoded.pdf");
    await run("qpdf", ["--qdf", "--object-streams=disable", "--decode-level=all", file, target]);
    return (await readFile(target)).toString("latin1");
  });
}

export function qpdfJson(bytes: Uint8Array, key: string): Promise<Record<string, unknown>> {
  return withFile(bytes, async (file) => JSON.parse(await run("qpdf", ["--json", `--json-key=${key}`, file])));
}

export interface TextWord {
  readonly text: string;
  /** Edges in points from the top left of the displayed page. */
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Position of each word as displayed, after rotation and cropping. */
export function wordsOf(bytes: Uint8Array, page = 1): Promise<TextWord[]> {
  return withFile(bytes, async (file) => {
    const html = await run("pdftotext", ["-bbox", "-cropbox", "-f", String(page), "-l", String(page), file, "-"]);
    return [...html.matchAll(/<word xMin="(.*?)" yMin="(.*?)" xMax="(.*?)" yMax="(.*?)">(.*?)<\/word>/g)].map(
      ([, left, top, right, bottom, text]) => ({
        text,
        left: Number(left),
        top: Number(top),
        right: Number(right),
        bottom: Number(bottom),
      }),
    );
  });
}

export interface Raster {
  readonly width: number;
  readonly height: number;
  /** Colour at a point of the displayed page, from its top left. */
  at(x: number, y: number): [number, number, number];
  /** Smallest box around pixels that match, or null. */
  boundsOf(matches: (rgb: [number, number, number]) => boolean): { left: number; top: number; right: number; bottom: number } | null;
}

/** Renders one page at 72 dpi, so that one pixel is one point. */
export function renderPage(bytes: Uint8Array, page = 1): Promise<Raster> {
  return withFile(bytes, async (file, directory) => {
    await run("pdftoppm", ["-r", "72", "-cropbox", "-f", String(page), "-l", String(page), file, join(directory, "page")]);
    const name = (await readdir(directory)).find((entry) => entry.endsWith(".ppm"));
    if (!name) throw new Error("pdftoppm wrote no image");
    const data = await readFile(join(directory, name));
    const header = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(data.subarray(0, 64).toString("latin1"));
    if (!header) throw new Error("not a PPM image");
    const [width, height] = [Number(header[1]), Number(header[2])];
    const at = (x: number, y: number): [number, number, number] => {
      const offset = header[0].length + 3 * (Math.floor(y) * width + Math.floor(x));
      return [data[offset], data[offset + 1], data[offset + 2]];
    };
    return {
      width,
      height,
      at,
      boundsOf(matches) {
        let bounds: { left: number; top: number; right: number; bottom: number } | null = null;
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            if (!matches(at(x, y))) continue;
            bounds = bounds
              ? { left: Math.min(bounds.left, x), top: bounds.top, right: Math.max(bounds.right, x + 1), bottom: y + 1 }
              : { left: x, top: y, right: x + 1, bottom: y + 1 };
          }
        }
        return bounds;
      },
    };
  });
}

/** Attachments as poppler lists them. */
export function listedAttachments(bytes: Uint8Array): Promise<string> {
  return withFile(bytes, (file) => run("pdfdetach", ["-list", "-enc", "UTF-8", file]));
}
