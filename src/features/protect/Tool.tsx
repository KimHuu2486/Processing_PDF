import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { ALL_PERMISSIONS, isRestricted, type Permissions } from "../../pdf/permissions";
import { toJobErrorInfo } from "../../platform/errors";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { labelStyles } from "../../ui/primitives/fieldStyles";
import { Select } from "../../ui/primitives/Select";
import { MoreSettings } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PasswordField } from "../shared/PasswordField";
import { splitPasswordError } from "../shared/passwordError";
import { PlainFile } from "../shared/PlainFile";
import { routeOptionOrNone } from "../shared/routeParam";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useOutputName } from "../shared/useOutputName";
import { useToolJob } from "../shared/useToolJob";
import { type ProtectInput, type ProtectMessages, protectOperation, readNewPassword } from "./operation";
import tool from "./tool";
import { useProtectedSource } from "./useProtectedSource";

const execution: Execution<ProtectInput> = { kind: "local", local: protectOperation };

const PRINTING = ["high", "low", "none"] as const;
const FLAGS = ["copying", "modifying", "annotating", "fillingForms", "assembling"] as const;
const NO_PASSWORDS = { current: "", open: "", owner: "" };

/** Why a new password cannot be used. Null for a good or an empty one. */
function problemOf(password: string) {
  if (!password) return null;
  try {
    readNewPassword(password);
    return null;
  } catch (error) {
    return toJobErrorInfo(error).message;
  }
}

export default function ProtectTool() {
  const { t, text } = useI18n<ProtectMessages>();
  const { source, admission, close } = useProtectedSource();
  const [passwords, setPasswords] = useState(NO_PASSWORDS);
  /** Null until the user changes something: the limits of the file then. */
  const [chosen, setChosen] = useState<Permissions | null>(null);
  const [opensLimits] = useState(() => routeOptionOrNone("mode", ["permissions"]) !== undefined);
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_protected"));

  const protection = source?.protection.isProtected ? source.protection : null;
  const permissions = chosen ?? protection?.permissions ?? ALL_PERMISSIONS;
  const isLimited = isRestricted(permissions);
  const needsCurrent = protection !== null && !protection.canChange;
  const needsOwner = protection !== null && isRestricted(protection.permissions);

  const toolJob = useToolJob(execution, { changes: [source, passwords, permissions, name.fileName] });
  const { job, passwordError } = splitPasswordError(toolJob);
  const isLocked = job.isProcessing;
  const problems = { open: problemOf(passwords.open), owner: isLimited ? problemOf(passwords.owner) : null };
  const set = (field: keyof typeof NO_PASSWORDS) => (value: string) =>
    setPasswords((old) => ({ ...old, [field]: value }));

  function startOver() {
    close();
    setPasswords(NO_PASSWORDS);
    setChosen(null);
    name.reset();
    toolJob.reset();
  }

  function missing(): string | undefined {
    if (needsCurrent && !passwords.current) return t("protect.missing-current");
    if (!passwords.open && !isLimited) return t("protect.missing");
    if (problems.open || problems.owner) return t("protect.check-password");
    if (isLimited && !passwords.owner) return t("protect.missing-owner");
    if (isLimited && passwords.owner === passwords.open) return t("protect.same-passwords");
    return undefined;
  }

  const done = protection ? "protect.done-change" : passwords.open ? "protect.done" : "protect.done-limits";

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t(protection ? "protect.submit-change" : "protect.submit")}
          missing={missing()}
          onRun={() =>
            source &&
            toolJob.run({
              file: toInputFile(source),
              currentPassword: needsCurrent ? passwords.current : undefined,
              openPassword: passwords.open || undefined,
              ownerPassword: isLimited ? passwords.owner : undefined,
              permissions,
              outputName: name.fileName,
            })
          }
          doneTitle={t(done)}
          note={t("protect.open-help")}
          hasNext={false}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <PlainFile file={source.file} onRemove={startOver} isDisabled={isLocked} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
        {protection && <p className="text-sm text-text-2">{t("protect.is-protected")}</p>}
      </div>
      {source && (
        <>
          {needsCurrent && (
            <PasswordField
              label={t(needsOwner ? "protect.current-owner" : "protect.current")}
              help={needsOwner ? t("core.password.owner-help") : undefined}
              value={passwords.current}
              onChange={set("current")}
              error={passwordError && text(passwordError)}
              isDisabled={isLocked}
            />
          )}
          <PasswordField
            label={t("protect.open")}
            help={t(protection ? "protect.open-help-change" : "protect.open-help")}
            value={passwords.open}
            onChange={set("open")}
            error={problems.open ? text(problems.open) : undefined}
            isDisabled={isLocked}
          />
          <MoreSettings title={t("protect.limits")} isInitiallyOpen={opensLimits || needsOwner}>
            <p className="text-sm text-text-2">{t("protect.limits-note")}</p>
            <Select
              label={t("protect.printing")}
              value={permissions.printing}
              onChange={(printing) => setChosen({ ...permissions, printing })}
              options={PRINTING.map((id) => ({ id, label: t(`protect.printing.${id}`) }))}
              isDisabled={isLocked}
            />
            <fieldset className="grid min-w-0">
              <legend className={labelStyles}>{t("protect.allowed")}</legend>
              {FLAGS.map((flag) => (
                <Checkbox
                  key={flag}
                  label={t(`protect.${flag}`)}
                  isSelected={permissions[flag]}
                  onChange={(isAllowed) => setChosen({ ...permissions, [flag]: isAllowed })}
                  isDisabled={isLocked}
                />
              ))}
            </fieldset>
            {isLimited && (
              <PasswordField
                label={t("core.password.owner")}
                help={t("protect.owner-help")}
                value={passwords.owner}
                onChange={set("owner")}
                error={problems.owner ? text(problems.owner) : undefined}
                isDisabled={isLocked}
              />
            )}
          </MoreSettings>
          <OutputNameField name={name} isDisabled={isLocked} />
        </>
      )}
    </ToolPage>
  );
}
