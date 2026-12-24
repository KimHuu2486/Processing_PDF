import { jsonOutput } from "../../pdf/jsonOutput";
import { readProtection } from "../../pdf/openProtected";
import { isRestricted } from "../../pdf/permissions";
import { defineOperation } from "../../platform/operation";
import { type ProtectionReport, readProtectionOperation } from "./operation";

export default defineOperation(readProtectionOperation, async ({ file, password }) => {
  const protection = await readProtection(file, password);
  const report: ProtectionReport = protection
    ? {
        isProtected: true,
        ...protection,
        access: protection.access ?? null,
        canChange: protection.access === "owner" || (protection.access === "user" && !isRestricted(protection.permissions)),
      }
    : { isProtected: false };
  return jsonOutput(file.name, "_protection", report);
});
