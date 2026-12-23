import { uniqueNames } from "../../pdf/attachments";
import { loadPdf } from "../../pdf/document";
import { readExtras } from "../../pdf/documentExtras";
import { suffixedFileName } from "../../pdf/naming";
import { savePageSelection } from "../../pdf/savePageSelection";
import { invalidInput, validatePageRange } from "../../pdf/validation";
import type { OutputFile } from "../../platform/job";
import type { Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { message, type SplitMethod, splitFilesOperation } from "./operation";

interface Part {
  readonly suffix: string;
  readonly indices: readonly number[];
}

const MAX_LISTED_FILES = 5;

function plan(method: SplitMethod, pageCount: number): Part[] {
  const digits = String(pageCount).length;
  const range = (start: number, end: number, pad = 0): Part => {
    const label = (page: number) => String(page).padStart(pad, "0");
    return {
      suffix: start === end ? `_${label(start)}` : `_${label(start)}-${label(end)}`,
      indices: Array.from({ length: end - start + 1 }, (_, index) => start - 1 + index),
    };
  };
  const every = (size: number) =>
    Array.from({ length: Math.ceil(pageCount / size) }, (_, index) =>
      range(index * size + 1, Math.min(pageCount, (index + 1) * size), digits));

  switch (method.kind) {
    case "ranges":
      return method.ranges.map((entry) => {
        const { start, end } = validatePageRange(entry, pageCount);
        return range(start, end);
      });
    case "single":
      return every(1);
    case "every":
      return every(method.size);
    case "parity": {
      const all = Array.from({ length: pageCount }, (_, index) => index);
      const odd = { suffix: "_odd", indices: all.filter((index) => index % 2 === 0) };
      const even = { suffix: "_even", indices: all.filter((index) => index % 2 === 1) };
      const parts = method.pages === "both" ? [odd, even] : [method.pages === "odd" ? odd : even];
      if (parts.some(({ indices }) => indices.length === 0)) {
        throw invalidInput(message("split.error.no-even-pages"));
      }
      return parts;
    }
  }
}

/** Combines equal warnings and names the file that each page number refers to. */
function combineWarnings(files: ReadonlyArray<{ name: string; warnings: readonly Message[] }>): Message[] {
  const combined = new Map<string, string[]>();
  for (const { name, warnings } of files) {
    for (const { key, params } of warnings) {
      const places = combined.get(key) ?? [];
      if (params) places.push(files.length > 1 ? `${params.pages} (${name})` : String(params.pages));
      combined.set(key, places);
    }
  }
  return [...combined].map(([key, places]) => {
    if (places.length === 0) return { key };
    const listed = places.slice(0, MAX_LISTED_FILES).join(", ");
    return { key, params: { pages: places.length > MAX_LISTED_FILES ? `${listed}…` : listed } };
  });
}

export default defineOperation(splitFilesOperation, async ({ file, method }, context) => {
  const source = await loadPdf(file);
  const parts = plan(method, source.getPageCount());
  const extras = readExtras(source);
  const unique = uniqueNames();
  const files: OutputFile[] = [];
  const warnings: { name: string; warnings: readonly Message[] }[] = [];
  for (const [index, { suffix, indices }] of parts.entries()) {
    const name = unique(suffixedFileName(file.name, suffix));
    const result = await savePageSelection(source, indices, { name, attachments: "drop", extras }, {
      ...context,
      // Each file is saved in turn; the job as a whole is still processing.
      progress: () => {},
    });
    files.push(result.file);
    warnings.push({ name, warnings: result.warnings });
    context.progress({
      phase: "processing",
      fraction: (index + 1) / parts.length,
      message: message("split.files-progress", { file: index + 1, files: parts.length }),
    });
  }
  return { files, warnings: combineWarnings(warnings) };
});
