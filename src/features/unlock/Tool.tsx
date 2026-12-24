import { useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { isRestricted } from "../../pdf/permissions";
import { useI18n } from "../../platform/i18n";
import { needsPassword, useProtectedFiles } from "../protect/protectedFiles";
import { OutputNameField } from "../shared/OutputNameField";
import { PasswordField } from "../shared/PasswordField";
import { isAboutPassword, splitPasswordError } from "../shared/passwordError";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useOutputName } from "../shared/useOutputName";
import { useStepJob } from "../shared/useStepJob";
import type { UnlockMessages } from "./operation";
import step, { openLocked } from "./step";
import tool from "./tool";

const SETTINGS = {};

export default function UnlockTool() {
  const { t, text } = useI18n<UnlockMessages>();
  const files = useProtectedFiles(openLocked);
  const { items, source, isSeveral } = files;
  /** Tried on every file that has no password of its own here. */
  const [common, setCommon] = useState("");
  const [own, setOwn] = useState<Readonly<Record<string, string>>>({});
  const passwords = useMemo(
    () => Object.fromEntries(items.map(({ id }) => [id, own[id] || common])),
    [items, own, common],
  );
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_unlocked"));
  const work = useStepJob(step, {
    tool,
    files: items,
    settings: SETTINGS,
    outputName: name.fileName,
    passwords,
  });
  const { job, passwordError } = splitPasswordError(work.job);

  const locked = items.filter(needsPassword);
  const protection = source?.protection.isProtected ? source.protection : null;
  const needsOwner = !isSeveral && protection !== null && isRestricted(protection.permissions);

  // A file that did not open with the shared password gets a field of its own.
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const refused = work.batch.rows.filter(({ error }) => isAboutPassword(error)).map(({ id }) => id);
  if (refused.some((id) => !asked.has(id))) setAsked(new Set([...asked, ...refused]));

  function startOver() {
    files.close();
    setCommon("");
    setOwn({});
    setAsked(new Set());
    name.reset();
    work.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={{ ...work, job }}
          label={t("unlock.submit")}
          missing={
            locked.some(({ id }) => !passwords[id])
              ? t(needsOwner ? "unlock.missing-owner" : "unlock.missing")
              : undefined
          }
          onRun={() => work.run()}
          doneTitle={t("unlock.done")}
          note={t("unlock.note")}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} />
      {source && (
        <>
          {locked.length > 0 ? (
            <PasswordField
              label={isSeveral ? t("unlock.common") : needsOwner ? t("core.password.owner") : t("unlock.password")}
              help={
                isSeveral ? t("unlock.common-help") : needsOwner ? t("core.password.owner-help") : undefined
              }
              value={common}
              onChange={setCommon}
              error={!isSeveral && passwordError ? text(passwordError) : undefined}
              isDisabled={work.isLocked}
            />
          ) : (
            !isSeveral && <p className="text-sm text-text-2">{t("unlock.no-password-needed")}</p>
          )}
          {isSeveral &&
            items
              .filter(({ id }) => asked.has(id))
              .map(({ id, name: fileName }) => (
                <PasswordField
                  key={id}
                  label={t("core.batch.password", { name: fileName })}
                  value={own[id] ?? ""}
                  onChange={(password) => setOwn((old) => ({ ...old, [id]: password }))}
                  isDisabled={work.isLocked}
                />
              ))}
          {!isSeveral && <OutputNameField name={name} isDisabled={work.isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
