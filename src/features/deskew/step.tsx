import { defineServerStep } from "../shared/serverStep";
import { deskewOperation, type DeskewMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<DeskewMessages>()({
  tool: tool.id,
  operation: deskewOperation,
  input: "pdf",
  maxPages: 30,
  output: { suffix: "_straight", extension: ".pdf" },
  submit: "deskew.submit",
  done: "deskew.done",
  limits: ["deskew.limit-range", "deskew.limit-corners"],
});
