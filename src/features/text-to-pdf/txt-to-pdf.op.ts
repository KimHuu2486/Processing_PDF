import { savePdf } from "../../pdf/document";
import { defineOperation } from "../../platform/operation";
import { decodeTextFile } from "./decodeText";
import { Layout } from "./layout";
import { message, txtToPdfOperation } from "./operation";

const TAB_SIZE = 8;

function expandTabs(line: string): string {
  let expanded = "";
  for (const character of line) {
    expanded += character === "\t" ? " ".repeat(TAB_SIZE - (expanded.length % TAB_SIZE)) : character;
  }
  return expanded;
}

export default defineOperation(txtToPdfOperation, async (input, context) => {
  context.progress({ phase: "loading", fraction: null });
  const { text, guessed } = await decodeTextFile(input.file);
  const layout = await Layout.create(input, context);
  // Form feeds separate pages, as in the text that pdftotext writes. One at the end adds none.
  text.replace(/[\f\n]+$/, "").split("\f").forEach((page, index) => {
    if (index > 0) layout.newPage();
    for (const line of page.split("\n")) layout.paragraph([{ text: expandTabs(line), style: {} }]);
  });
  const warnings = layout.finish();
  if (guessed) warnings.push(message("text-to-pdf.encoding-guessed"));
  return { ...(await savePdf(layout.document, input.outputName, context)), warnings };
});
