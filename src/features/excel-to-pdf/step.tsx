import { defineServerStep } from "../shared/serverStep";
import { excelToPdfOperation, type ExcelToPdfMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<ExcelToPdfMessages>()({
  tool: tool.id,
  operation: excelToPdfOperation,
  input: "xlsx",
  maxPages: 100,
  output: { suffix: "", extension: ".pdf" },
  submit: "excel-to-pdf.submit",
  done: "excel-to-pdf.done",
  limits: ["excel-to-pdf.limit-pages", "excel-to-pdf.limit-layout", "excel-to-pdf.limit-macros"],
  option: { name: "fitToWidth", label: "excel-to-pdf.fit", help: "excel-to-pdf.fit-help" },
});
