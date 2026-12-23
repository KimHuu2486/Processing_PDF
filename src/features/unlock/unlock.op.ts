import { savePdf } from "../../pdf/document";
import { openForProtectionChange } from "../../pdf/openProtected";
import { isSigned } from "../../pdf/signatures";
import { invalidInput } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, unlockOperation } from "./operation";

export default defineOperation(unlockOperation, async ({ file, password, outputName }, context) => {
  context.progress({ phase: "loading", fraction: null });
  const { document, protection } = await openForProtectionChange(file, password);
  if (!protection) throw invalidInput(message("unlock.error.not-protected"));
  const output = await savePdf(document, outputName, context);
  return { ...output, warnings: isSigned(document) ? [message("unlock.warning.signature")] : [] };
});
