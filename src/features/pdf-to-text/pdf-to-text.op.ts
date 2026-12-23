import { formatPages } from "../../pdf/copyWarnings";
import { suffixedFileName } from "../../pdf/naming";
import { eachPage, selectPages } from "../../pdf/pageSelection";
import { readTextLines } from "../../pdf/pageText";
import { withPdfReader } from "../../pdf/render";
import { JobError } from "../../platform/errors";
import { defineOperation } from "../../platform/operation";
import { message, pdfToTextOperation } from "./operation";

const JOINTS = { "form-feed": "\f", "blank-line": "\n", rule: "\n" } as const;

export default defineOperation(pdfToTextOperation, async ({ file, pages, pageSeparator }, context) => {
  context.progress({ phase: "loading", fraction: null });
  return withPdfReader(file, async (reader) => {
    const texts: string[] = [];
    const empty: number[] = [];
    const selected = selectPages(pages, reader.pageCount);
    await eachPage(selected, context, (params) => message("pdf-to-text.progress", params), async (index) => {
      const lines = await reader.withPage(index, readTextLines);
      if (lines.length === 0) empty.push(index + 1);
      const heading = pageSeparator === "rule" ? `--- ${index + 1} ---\n` : "";
      texts.push(heading + lines.map(({ text, startsBlock }) => `${startsBlock ? "\n" : ""}${text}\n`).join(""));
    });
    if (empty.length === selected.length) {
      throw new JobError("unsupported-file", { message: message("pdf-to-text.no-text"), file: file.name });
    }
    const mimeType = "text/plain;charset=utf-8";
    return {
      files: [{
        name: suffixedFileName(file.name, "", ".txt"),
        mimeType,
        blob: new Blob([texts.join(JOINTS[pageSeparator])], { type: mimeType }),
      }],
      warnings: empty.length
        ? [message("pdf-to-text.pages-without-text", { pages: formatPages(empty) })]
        : [],
    };
  });
});
