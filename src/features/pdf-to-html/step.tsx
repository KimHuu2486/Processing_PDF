import { defineServerStep } from "../shared/serverStep";
import { pdfToHtmlOperation, type PdfToHtmlMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<PdfToHtmlMessages>()({
  tool: tool.id,
  operation: pdfToHtmlOperation,
  input: "pdf",
  maxPages: 50,
  output: { suffix: "", extension: ".html" },
  submit: "pdf-to-html.submit",
  done: "pdf-to-html.done",
  limits: ["pdf-to-html.limit-lost", "pdf-to-html.limit-fixed"],
});
