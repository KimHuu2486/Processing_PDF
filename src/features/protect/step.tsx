import { useI18n } from "../../platform/i18n";
import { toJobErrorInfo } from "../../platform/errors";
import type { Execution } from "../../platform/runner";
import type { Permissions } from "../../pdf/permissions";
import { toInputFile } from "../shared/inputFile";
import { shape } from "../shared/readSettings";
import { defineStep, type StepFile } from "../shared/step";
import { type ProtectInput, type ProtectMessages, protectOperation, readNewPassword } from "./operation";

const execution: Execution<ProtectInput> = { kind: "local", local: protectOperation };

/** What the screen of the tool collects. It has passwords, so it is never saved. */
export interface NewProtection {
  readonly open: string;
  readonly owner: string;
  /** Undefined keeps the limits that a file has. */
  readonly permissions?: Permissions;
}

export const toProtectInput = (
  { open, owner, permissions }: NewProtection,
  { file, password }: StepFile,
  outputName: string,
): ProtectInput => ({
  file: toInputFile({ file }),
  currentPassword: password,
  openPassword: open || undefined,
  ownerPassword: owner || undefined,
  permissions,
  outputName,
});

/** Why a new password cannot be used. Null for a good or an empty one. */
export function problemOf(password: string) {
  if (!password) return null;
  try {
    readNewPassword(password);
    return null;
  } catch (error) {
    return toJobErrorInfo(error).message;
  }
}

function Form() {
  const { t } = useI18n<ProtectMessages>();
  return <p className="text-text-2">{t("protect.step-help")}</p>;
}

/** In a workflow it sets a password to open the file. Limits need a second one and stay in the tool. */
export default defineStep<ProtectMessages>()({
  tool: "protect",
  initial: (): object => ({}),
  Form,
  execution: () => execution,
  toInput: (_, file, { outputName, secret = "" }) => toProtectInput({ open: secret, owner: "" }, file, outputName),
  output: () => ({ suffix: "_protected", extension: ".pdf" }),
  place: "last",
  secret: { label: "protect.open", help: "protect.open-help", problem: problemOf },
  summary: (_, t) => t("protect.step-summary"),
  isSettings: shape<object>({}),
});
