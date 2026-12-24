/** Checks files with qpdf and poppler, which share no code with this project. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createCanvas, loadImage } from "@napi-rs/canvas";

export interface Raster {
  readonly width: number;
  readonly height: number;
  /** RGBA */
  readonly data: Uint8ClampedArray;
}

function isInstalled(binary: string): boolean {
  try {
    execFileSync("which", [binary], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Pass to `describe.skipIf`; in CI a missing tool must fail instead. */
export const withoutNativeTools =
  !process.env.CI && !["qpdf", "pdftotext", "pdftoppm", "pdfimages", "pdfinfo"].every(isInstalled);

async function bytesOf(file: Blob | Uint8Array): Promise<Uint8Array> {
  return file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : file;
}

const INPUT = "input.pdf";

/** Runs a program on the file, whose path replaces `$file`; `$dir` is an empty folder. */
export async function runNative(
  file: Blob | Uint8Array,
  program: string,
  ...parameters: string[]
): Promise<{ stdout: string; outputs: Map<string, Buffer> }> {
  const directory = mkdtempSync(join(tmpdir(), "pdf-tools-"));
  try {
    // Ubuntu lets qpdf open files in the temporary folder only if they end in .pdf.
    const path = join(directory, INPUT);
    writeFileSync(path, await bytesOf(file));
    const stdout = execFileSync(
      program,
      parameters.map((value) => value.replace("$file", path).replace("$dir", directory)),
      { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] },
    );
    const names = readdirSync(directory).filter((name) => name !== INPUT).sort();
    return { stdout, outputs: new Map(names.map((name) => [name, readFileSync(join(directory, name))])) };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Throws unless qpdf finds the file free of errors and warnings. */
export async function qpdfCheck(file: Blob | Uint8Array): Promise<void> {
  await runNative(file, "qpdf", "--check", "$file");
}

/** Text per page, as poppler reads it. */
export async function popplerText(file: Blob | Uint8Array, ...options: string[]): Promise<string[]> {
  const { stdout } = await runNative(file, "pdftotext", "-enc", "UTF-8", ...options, "$file", "-");
  return stdout.split("\f").slice(0, -1);
}

export async function decodeImage(bytes: Blob | Uint8Array): Promise<Raster> {
  const image = await loadImage(Buffer.from(await bytesOf(bytes)));
  const context = createCanvas(image.width, image.height).getContext("2d");
  context.drawImage(image, 0, 0);
  const { width, height, data } = context.getImageData(0, 0, image.width, image.height);
  return { width, height, data };
}

export async function popplerRender(file: Blob | Uint8Array, dpi = 72): Promise<Raster[]> {
  const { outputs } = await runNative(file, "pdftoppm", "-png", "-cropbox", "-r", `${dpi}`, "$file", "$dir/page");
  return Promise.all([...outputs.values()].map(decodeImage));
}

export function pixel({ width, data }: Raster, x: number, y: number): number[] {
  const index = 4 * (Math.floor(y) * width + Math.floor(x));
  return [...data.slice(index, index + 3)];
}

/**
 * Largest difference between the mean colours of matching blocks, 0 to 255.
 * Renderers smooth edges differently, but a block's mean stays close.
 */
export function blockDifference(a: Raster, b: Raster, size = 8): number {
  if (Math.abs(a.width - b.width) > 1 || Math.abs(a.height - b.height) > 1) {
    throw new Error(`Sizes differ: ${a.width} x ${a.height} and ${b.width} x ${b.height}`);
  }
  const mean = ({ width, data }: Raster, left: number, top: number, channel: number) => {
    let sum = 0;
    for (let y = top; y < top + size; y += 1) {
      for (let x = left; x < left + size; x += 1) sum += data[4 * (y * width + x) + channel];
    }
    return sum / size ** 2;
  };
  let largest = 0;
  for (let top = 0; top + size <= Math.min(a.height, b.height); top += size) {
    for (let left = 0; left + size <= Math.min(a.width, b.width); left += size) {
      for (const channel of [0, 1, 2]) {
        largest = Math.max(largest, Math.abs(mean(a, left, top, channel) - mean(b, left, top, channel)));
      }
    }
  }
  return largest;
}
