import { defineServerStep } from "../shared/serverStep";
import { pdfToExcelOperation, type PdfToExcelMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<PdfToExcelMessages>()({
  tool: tool.id,
  operation: pdfToExcelOperation,
  input: "pdf",
  maxPages: 50,
  output: { suffix: "", extension: ".xlsx" },
  submit: "pdf-to-excel.submit",
  done: "pdf-to-excel.done",
  limits: ["pdf-to-excel.limit-lines", "pdf-to-excel.limit-numbers"],
});
