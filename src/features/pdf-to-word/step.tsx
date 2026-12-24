import { defineServerStep } from "../shared/serverStep";
import { pdfToWordOperation, type PdfToWordMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<PdfToWordMessages>()({
  tool: tool.id,
  operation: pdfToWordOperation,
  input: "pdf",
  maxPages: 30,
  output: { suffix: "", extension: ".docx" },
  submit: "pdf-to-word.submit",
  done: "pdf-to-word.done",
  limits: ["pdf-to-word.limit-approximate", "pdf-to-word.limit-lost", "pdf-to-word.limit-scans"],
});
