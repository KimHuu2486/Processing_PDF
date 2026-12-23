import { removeArchiveClaim } from "../../pdf/archiveClaim";
import { openForProtectionChange } from "../../pdf/openProtected";
import { ALL_PERMISSIONS } from "../../pdf/permissions";
import { saveProtected } from "../../pdf/saveProtected";
import { isSigned } from "../../pdf/signatures";
import type { Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { message, planProtection, protectOperation } from "./operation";

export default defineOperation(
  protectOperation,
  async ({ file, currentPassword, permissions, outputName, ...passwords }, context) => {
    context.progress({ phase: "loading", fraction: null });
    const { document, protection } = await openForProtectionChange(file, currentPassword);
    const plan = planProtection(passwords, permissions ?? protection?.permissions ?? ALL_PERMISSIONS);
    const warnings: Message[] = [];
    if (plan.risky) warnings.push(message("protect.warning.accents"));
    if (plan.limited) warnings.push(message("protect.warning.limits"));
    if (isSigned(document)) warnings.push(message("protect.warning.signature"));
    if (removeArchiveClaim(document)) warnings.push(message("protect.warning.archive"));
    const output = await saveProtected(document, outputName, plan, context);
    return { ...output, warnings };
  },
);
