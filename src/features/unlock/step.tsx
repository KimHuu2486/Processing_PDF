import { invalidInput } from "../../pdf/validation";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { needsPassword, openProtected, type ProtectedSource } from "../protect/protectedFiles";
import { toInputFile } from "../shared/inputFile";
import { shape } from "../shared/readSettings";
import { defineStep } from "../shared/step";
import { message, unlockOperation, type UnlockInput, type UnlockMessages } from "./operation";

const execution: Execution<UnlockInput> = { kind: "local", local: unlockOperation };

/** Refuses a file that has nothing to remove. */
export async function openLocked(file: File, signal?: AbortSignal): Promise<ProtectedSource> {
  const source = await openProtected(file, signal);
  if (!source.protection.isProtected) throw invalidInput(message("unlock.error.not-protected"));
  return source;
}

function Form() {
  const { t } = useI18n<UnlockMessages>();
  return <p className="text-text-2">{t("unlock.step-help")}</p>;
}

export default defineStep<UnlockMessages>()({
  tool: "unlock",
  initial: (): object => ({}),
  Form,
  execution: () => execution,
  toInput: (_, { file, password = "" }, { outputName }) => ({ file: toInputFile({ file }), password, outputName }),
  open: async (file, signal) => {
    const source = await openLocked(file, signal);
    return { file, needsPassword: needsPassword(source) };
  },
  output: () => ({ suffix: "_unlocked", extension: ".pdf" }),
  place: "first",
  summary: (_, t) => t("unlock.step-summary"),
  isSettings: shape<object>({}),
});
