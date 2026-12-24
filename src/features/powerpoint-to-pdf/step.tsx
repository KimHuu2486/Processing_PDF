import { defineServerStep } from "../shared/serverStep";
import { powerpointToPdfOperation, type PowerpointToPdfMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<PowerpointToPdfMessages>()({
  tool: tool.id,
  operation: powerpointToPdfOperation,
  input: "pptx",
  maxPages: 40,
  output: { suffix: "", extension: ".pdf" },
  submit: "powerpoint-to-pdf.submit",
  done: "powerpoint-to-pdf.done",
  limits: ["powerpoint-to-pdf.limit-static", "powerpoint-to-pdf.limit-layout", "powerpoint-to-pdf.limit-macros"],
});
