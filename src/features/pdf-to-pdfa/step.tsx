import { defineServerStep } from "../shared/serverStep";
import { pdfToPdfaOperation, type PdfToPdfaMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<PdfToPdfaMessages>()({
  tool: tool.id,
  operation: pdfToPdfaOperation,
  input: "pdf",
  maxPages: 30,
  output: { suffix: "_pdfa", extension: ".pdf" },
  submit: "pdf-to-pdfa.submit",
  done: "pdf-to-pdfa.done",
  limits: ["pdf-to-pdfa.limit-password", "pdf-to-pdfa.limit-checked"],
  remedy: {
    problem: "validation-failed",
    label: "pdf-to-pdfa.pictures",
    options: { asPictures: true },
  },
});
