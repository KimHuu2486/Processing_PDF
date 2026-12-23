import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { isRestricted } from "../../pdf/permissions";
import { invalidInput } from "../../pdf/validation";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { type ProtectedSource, useProtectedSource } from "../protect/useProtectedSource";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PasswordField } from "../shared/PasswordField";
import { splitPasswordError } from "../shared/passwordError";
import { PlainFile } from "../shared/PlainFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useOutputName } from "../shared/useOutputName";
import { useToolJob } from "../shared/useToolJob";
import { message, unlockOperation, type UnlockInput, type UnlockMessages } from "./operation";
import tool from "./tool";

const execution: Execution<UnlockInput> = { kind: "local", local: unlockOperation };

function requireProtection({ protection }: ProtectedSource) {
  if (!protection.isProtected) throw invalidInput(message("unlock.error.not-protected"));
}

export default function UnlockTool() {
  const { t, text } = useI18n<UnlockMessages>();
  const { source, admission, close } = useProtectedSource(requireProtection);
  const [password, setPassword] = useState("");
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_unlocked"));
  const toolJob = useToolJob(execution, { changes: [source, password, name.fileName] });
  const { job, passwordError } = splitPasswordError(toolJob);

  const protection = source?.protection.isProtected ? source.protection : null;
  const needsOwner = protection !== null && isRestricted(protection.permissions);
  const needsPassword = protection !== null && !protection.canChange;

  function startOver() {
    close();
    setPassword("");
    name.reset();
    toolJob.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t("unlock.submit")}
          missing={needsPassword && !password ? t(needsOwner ? "unlock.missing-owner" : "unlock.missing") : undefined}
          onRun={() =>
            source && toolJob.run({ file: toInputFile(source), password, outputName: name.fileName })
          }
          doneTitle={t("unlock.done")}
          note={t("unlock.note")}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <PlainFile file={source.file} onRemove={startOver} isDisabled={job.isProcessing} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
      </div>
      {source && (
        <>
          {needsPassword ? (
            <PasswordField
              label={needsOwner ? t("core.password.owner") : t("unlock.password")}
              help={needsOwner ? t("core.password.owner-help") : undefined}
              value={password}
              onChange={setPassword}
              error={passwordError && text(passwordError)}
              isDisabled={job.isProcessing}
            />
          ) : (
            <p className="text-sm text-text-2">{t("unlock.no-password-needed")}</p>
          )}
          <OutputNameField name={name} isDisabled={job.isProcessing} />
        </>
      )}
    </ToolPage>
  );
}
