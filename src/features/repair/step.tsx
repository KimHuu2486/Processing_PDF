import { defineServerStep } from "../shared/serverStep";
import { repairOperation, type RepairMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<RepairMessages>()({
  tool: tool.id,
  operation: repairOperation,
  input: "damaged-pdf",
  maxPages: 100,
  output: { suffix: "_repaired", extension: ".pdf" },
  submit: "repair.submit",
  done: "repair.done",
  limits: ["repair.limit-partial", "repair.limit-undetected"],
});
