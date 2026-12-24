import { defineServerStep } from "../shared/serverStep";
import { wordToPdfOperation, type WordToPdfMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<WordToPdfMessages>()({
  tool: tool.id,
  operation: wordToPdfOperation,
  input: "docx",
  maxPages: 100,
  output: { suffix: "", extension: ".pdf" },
  submit: "word-to-pdf.submit",
  done: "word-to-pdf.done",
  limits: ["word-to-pdf.limit-layout", "word-to-pdf.limit-macros"],
});
