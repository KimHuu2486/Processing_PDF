import { defineServerStep } from "../shared/serverStep";
import { sanitizeOperation, type SanitizeMessages } from "./operation";
import tool from "./tool";

export default defineServerStep<SanitizeMessages>()({
  tool: tool.id,
  operation: sanitizeOperation,
  input: "pdf",
  maxPages: 100,
  output: { suffix: "_clean", extension: ".pdf" },
  submit: "sanitize.submit",
  done: "sanitize.done",
  limits: ["sanitize.limit-removes", "sanitize.limit-keeps", "sanitize.limit-not-redaction"],
  option: { name: "removeLinks", label: "sanitize.links", help: "sanitize.links-help" },
});
