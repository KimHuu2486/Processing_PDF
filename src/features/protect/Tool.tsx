import { useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { ALL_PERMISSIONS, isRestricted, type Permissions } from "../../pdf/permissions";
import { useI18n } from "../../platform/i18n";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { labelStyles } from "../../ui/primitives/fieldStyles";
import { Select } from "../../ui/primitives/Select";
import { MoreSettings } from "../../ui/primitives/SettingsPanel";
import { OutputNameField } from "../shared/OutputNameField";
import { PasswordField } from "../shared/PasswordField";
import { splitPasswordError } from "../shared/passwordError";
import { routeOptionOrNone } from "../shared/routeParam";
import type { ToolStep } from "../shared/step";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useOutputName } from "../shared/useOutputName";
import { useStepJob } from "../shared/useStepJob";
import type { ProtectInput, ProtectMessages } from "./operation";
import { needsPassword, useProtectedFiles } from "./protectedFiles";
import step, { type NewProtection, problemOf, toProtectInput } from "./step";
import tool from "./tool";

/** The step together with what only this screen asks for. */
const work: Pick<ToolStep<NewProtection, ProtectInput>, "execution" | "toInput" | "output"> = {
  execution: () => step.execution({}),
  output: () => step.output({}),
  toInput: (settings, file, { outputName }) => toProtectInput(settings, file, outputName),
};

const PRINTING = ["high", "low", "none"] as const;
const FLAGS = ["copying", "modifying", "annotating", "fillingForms", "assembling"] as const;
const NO_PASSWORDS = { open: "", owner: "" };

export default function ProtectTool() {
  const { t, text } = useI18n<ProtectMessages>();
  const files = useProtectedFiles();
  const { items, source, isSeveral } = files;
  const [passwords, setPasswords] = useState(NO_PASSWORDS);
  /** Of files that are protected already, by their ids. */
  const [current, setCurrent] = useState<Readonly<Record<string, string>>>({});
  /** Null until the user changes something: the limits of the file then. */
  const [chosen, setChosen] = useState<Permissions | null>(null);
  const [opensLimits] = useState(() => routeOptionOrNone("mode", ["permissions"]) !== undefined);
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_protected"));

  // Several files have no limits in common. Each keeps its own until the user chooses some for all.
  const protection = !isSeveral && source?.protection.isProtected ? source.protection : null;
  const permissions = chosen ?? protection?.permissions ?? ALL_PERMISSIONS;
  const isLimited = isRestricted(permissions);
  const locked = items.filter(needsPassword);
  const needsOwner = protection !== null && isRestricted(protection.permissions);

  const settings = useMemo<NewProtection>(
    () => ({
      open: passwords.open,
      owner: isLimited ? passwords.owner : "",
      permissions: isSeveral ? (chosen ?? undefined) : permissions,
    }),
    [passwords, isLimited, isSeveral, chosen, permissions],
  );
  const job = useStepJob(work, { tool, files: items, settings, outputName: name.fileName, passwords: current });
  const single = splitPasswordError(job.job);
  const { isLocked } = job;
  const problems = { open: problemOf(passwords.open), owner: isLimited ? problemOf(passwords.owner) : null };
  const set = (field: keyof typeof NO_PASSWORDS) => (value: string) =>
    setPasswords((old) => ({ ...old, [field]: value }));

  function startOver() {
    files.close();
    setPasswords(NO_PASSWORDS);
    setCurrent({});
    setChosen(null);
    name.reset();
    job.reset();
  }

  function missing(): string | undefined {
    if (locked.some(({ id }) => !current[id])) return t("protect.missing-current");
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
        <StepAction
          tool={tool}
          work={{ ...job, job: single.job }}
          label={t(protection ? "protect.submit-change" : "protect.submit")}
          missing={missing()}
          onRun={() => job.run()}
          doneTitle={t(done)}
          note={t("protect.open-help")}
          hasNext={false}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        <StepFiles tool={tool} files={files} work={job} onStartOver={startOver} />
        {protection && <p className="text-sm text-text-2">{t("protect.is-protected")}</p>}
      </div>
      {source && (
        <>
          {locked.map(({ id, name: fileName }) => (
            <PasswordField
              key={id}
              label={
                isSeveral
                  ? t("core.batch.password", { name: fileName })
                  : t(needsOwner ? "protect.current-owner" : "protect.current")
              }
              help={needsOwner ? t("core.password.owner-help") : undefined}
              value={current[id] ?? ""}
              onChange={(password) => setCurrent((old) => ({ ...old, [id]: password }))}
              error={!isSeveral && single.passwordError ? text(single.passwordError) : undefined}
              isDisabled={isLocked}
            />
          ))}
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
          {!isSeveral && <OutputNameField name={name} isDisabled={isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
