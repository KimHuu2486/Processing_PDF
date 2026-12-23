import { PDFDocument, degrees } from "@cantoo/pdf-lib";

import type { InputFile, JobOutput, Progress } from "../platform/job";
import type { LocalOperation } from "../platform/operation";
import type { PageRotation } from "../pdf/types";

/** Runs an operation the way the worker does, without a worker. */
export async function runOperation<I>(operation: LocalOperation<I>, input: I) {
  const progress: Progress[] = [];
  operation.ref.validate(input);
  const output: JobOutput = await operation.run(input, {
    signal: new AbortController().signal,
    progress: (update) => progress.push(update),
  });
  return { output, progress };
}

export async function openOutput(output: JobOutput, index = 0): Promise<PDFDocument> {
  return PDFDocument.load(await output.files[index].blob.arrayBuffer());
}

export function inputFile(bytes: Uint8Array | string, name = "source.pdf"): InputFile {
  return { id: `id-${name}`, name, blob: new Blob([bytes as BlobPart], { type: "application/pdf" }) };
}

export async function pdfInput(
  sizes: ReadonlyArray<[number, number]>,
  { name, rotations = [] }: { name?: string; rotations?: PageRotation[] } = {},
): Promise<InputFile> {
  const document = await PDFDocument.create();
  sizes.forEach((size, index) => {
    document.addPage(size).setRotation(degrees(rotations[index] ?? 0));
  });
  return inputFile(await document.save(), name);
}
