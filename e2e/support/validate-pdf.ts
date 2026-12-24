// Checks produced PDFs with qpdf and poppler, independent of the library that wrote them.
import { execFile } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";

import { test } from "@playwright/test";

const run = promisify(execFile);

function onPath(binary: string): boolean {
  return (process.env.PATH ?? "").split(delimiter).some((directory) => {
    try {
      accessSync(join(directory, binary), constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

/** Returns why the binaries cannot be used (null if they can); throws instead in CI. */
export function requireBinaries(binaries: string[], ci = Boolean(process.env.CI)): string | null {
  const missing = binaries.filter((binary) => !onPath(binary));
  if (missing.length === 0) return null;
  const message = `Missing ${missing.join(", ")}: install qpdf and poppler-utils`;
  if (ci) throw new Error(message);
  return message;
}

/** Skips the current test locally when a binary is missing, fails it in CI. */
export function needBinaries(...binaries: string[]): void {
  const reason = requireBinaries(binaries);
  if (reason) test.skip(true, reason);
}

export interface PdfReport {
  pageCount: number;
  /** pdftotext output of each page, in order. */
  pages: string[];
}

export async function validatePdf(bytes: Buffer, { password }: { password?: string } = {}): Promise<PdfReport> {
  if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new Error("Output does not start with %PDF-");
  }
  needBinaries("qpdf", "pdfinfo", "pdftotext");
  const directory = await mkdtemp(join(tmpdir(), "validate-pdf-"));
  try {
    const file = join(directory, "output.pdf");
    await writeFile(file, bytes);
    const qpdfPassword = password === undefined ? [] : [`--password=${password}`];
    const popplerPassword = password === undefined ? [] : ["-upw", password];
    // qpdf exits 3 for warnings; a produced file must be clean, so any non-zero exit fails.
    await run("qpdf", [...qpdfPassword, "--check", file]).catch((error: { stdout?: string; stderr?: string }) => {
      throw new Error(`qpdf --check failed:\n${error.stdout ?? ""}${error.stderr ?? ""}`);
    });
    const info = (await run("pdfinfo", [...popplerPassword, file])).stdout;
    const pageCount = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1]);
    const text = (await run("pdftotext", [...popplerPassword, "-enc", "UTF-8", file, "-"], { maxBuffer: 1 << 26 })).stdout;
    // pdftotext ends every page with a form feed.
    return { pageCount, pages: text.split("\f").slice(0, pageCount) };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
