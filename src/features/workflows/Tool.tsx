import { FolderOpen, Plus } from "lucide-react";
import { createElement, useEffect, useState } from "react";

import { sanitizeFileName } from "../../pdf/naming";
import { AppPage } from "../../app/AppPage";
import { useAvailableTools, useLocalOnly } from "../../app/localOnly";
import { useI18n } from "../../platform/i18n";
import { jobRunner, serverTransport } from "../../platform/instance";
import type { Catalog } from "../../platform/messages";
import { BottomBar } from "../../ui/layouts/BottomBar";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { useHasNoSidePanel } from "../../ui/lib/useMediaQuery";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { StatusLine, type StatusLineProps } from "../../ui/primitives/StatusLine";
import { TextField } from "../../ui/primitives/TextField";
import { matchesType } from "../../ui/files/fileRules";
import type { BatchPlan } from "../shared/batch";
import { BatchAction } from "../shared/BatchAction";
import { toInputFile } from "../shared/inputFile";
import { moveItem } from "../shared/moveItem";
import { isAboutPassword } from "../shared/passwordError";
import { PasswordField } from "../shared/PasswordField";
import { permitFor } from "../shared/runStep";
import type { ServerSource } from "../shared/serverSource";
import { StepFiles } from "../shared/StepFiles";
import { useBatch } from "../shared/useBatch";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useHistory } from "../shared/useHistory";
import { type OpenFile, useOpenFiles } from "../shared/useOpenFiles";
import { useToolHeader } from "../shared/useToolHeader";
import { useUnsavedWork } from "../shared/useUnsavedWork";
import { AddStepDialog } from "./AddStepDialog";
import { openFor, runWorkflow, type WorkflowMessages } from "./runWorkflow";
import { SavedDialog } from "./SavedDialog";
import { saveWorkflow, useSavedWorkflows } from "./savedWorkflows";
import { StepRows } from "./StepRows";
import tool from "./tool";
import {
  EMPTY,
  extensionAfter,
  isBroken,
  joinsFiles,
  misplaced,
  MAX_NAME,
  MAX_STEPS,
  newStep,
  nextTools,
  stepOf,
  toolOf,
  uploads,
  type Workflow,
  type WorkflowStep,
} from "./workflow";

interface RunItem {
  readonly id: string;
  readonly name: string;
  readonly files: readonly OpenFile<ServerSource>[];
}

export default function WorkflowsTool() {
  const { t, text, localized } = useI18n<WorkflowMessages>();
  const { t: say, locale } = useI18n<Catalog>();
  const header = useToolHeader(tool);
  const isNarrow = useHasNoSidePanel();
  const available = useAvailableTools();
  const canUpload = useLocalOnly() === "off" && serverTransport.isConfigured;
  const { workflows } = useSavedWorkflows();

  const history = useHistory<Workflow>(EMPTY);
  const draft = history.present;
  const { steps } = draft;
  /** The draft as it was saved or opened, to know whether something would be lost. */
  const [kept, setKept] = useState<Workflow>(EMPTY);
  const isEdited = draft !== kept && (steps.length > 0 || draft.name !== "");
  useUnsavedWork(isEdited);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isAdding, setAdding] = useState(false);
  const [isListOpen, setListOpen] = useState(false);
  const [status, setStatus] = useState<StatusLineProps | null>(null);
  const [nameError, setNameError] = useState<string>();
  const checks = useFieldChecks();
  const selected = steps.find(({ id }) => id === selectedId);

  const first = steps.at(0);
  const files = useOpenFiles<ServerSource>({
    kind: "other",
    parse: (file, signal) => openFor(stepOf(first!.tool), file, signal),
  });
  const [passwords, setPasswords] = useState<Readonly<Record<string, string>>>({});
  /** New passwords by the id of the step. They are typed for a run and never saved. */
  const [secrets, setSecrets] = useState<Readonly<Record<string, string>>>({});
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const isTogether = joinsFiles(steps);
  const batch = useBatch<RunItem>({ changes: [files.items, steps, locale, secrets], isUsed: files.items.length > 0 });
  const refused = batch.rows
    .filter(({ error }) => isAboutPassword(error))
    .map(({ id }) => id);
  if (refused.some((id) => !asked.has(id))) setAsked(new Set([...asked, ...refused]));
  const locked = files.items.filter(({ id, needsPassword }) => needsPassword || asked.has(id));
  const isLocked = batch.isRunning;

  const uploading = steps.filter(uploads);
  const isUploading = canUpload && uploading.length > 0;
  const hasFiles = files.items.length > 0;
  useEffect(() => (isUploading && hasFiles ? serverTransport.prewarm() : undefined), [isUploading, hasFiles]);
  // Loaded ahead, so a workflow also runs after the connection is lost.
  useEffect(() => {
    const releases = steps.flatMap(({ tool: id, settings }) => {
      const execution = stepOf(id).execution(settings);
      return execution.kind === "server" ? [] : [jobRunner.prepare(execution.local)];
    });
    return () => releases.forEach((release) => release());
  }, [steps]);

  function edit(next: Partial<Workflow>, group?: string) {
    setStatus(null);
    history.change({ ...draft, ...next }, group);
  }
  function select(id: string | null) {
    // Text that was not accepted stays behind; the step keeps its last good value.
    checks.reset();
    setSelectedId(id);
  }
  function add(id: string) {
    const step = newStep(id, say, locale);
    edit({ steps: [...steps, step] });
    setAdding(false);
    select(step.id);
  }
  function open(workflow: Workflow) {
    history.change(workflow);
    setKept(workflow);
    setStatus(null);
    setNameError(undefined);
    select(null);
  }
  function save() {
    if (!draft.name.trim()) {
      setNameError(t("workflows.name-missing"));
      return;
    }
    if (steps.length === 0) {
      setStatus({ tone: "error", text: t("workflows.missing-steps") });
      return;
    }
    const saved = saveWorkflow(draft);
    if (!saved) {
      setStatus({ tone: "error", text: t("workflows.save-failed") });
      return;
    }
    // Same steps, so finished results stay.
    history.change(saved, "saved");
    setKept(saved);
    setStatus({ tone: "success", text: t("workflows.saved") });
  }

  function problemOf(step: WorkflowStep, index: number): string | undefined {
    if (isBroken(steps, index)) return t("workflows.broken", { type: extensionAfter(steps[index - 1]) });
    const place = misplaced(steps, index);
    if (place) return t(place === "first" ? "workflows.must-be-first" : "workflows.must-be-last");
    if (uploads(step) && !canUpload) {
      return t(serverTransport.isConfigured ? "workflows.needs-server" : "workflows.no-server");
    }
    return stepOf(step.tool).problem?.(step.settings, say);
  }
  const problems = new Map(
    steps.flatMap((step, index) => {
      const problem = problemOf(step, index);
      return problem ? [[step.id, problem] as const] : [];
    }),
  );

  /** Steps that ask for a new password before each run. */
  const asking = steps.flatMap(({ id, tool }, index) => {
    const { secret } = stepOf(tool);
    if (!secret) return [];
    const problem = secret.problem(secrets[id] ?? "");
    return [{ id, step: index + 1, label: say(secret.label), help: say(secret.help), problem: problem && text(problem) }];
  });

  const firstTool = first && toolOf(first.tool);
  const wrong = firstTool && files.items.find(({ file }) => !matchesType(file.name, file.type, firstTool.accept));
  function missing() {
    if (steps.length === 0) return t("workflows.missing-steps");
    const index = steps.findIndex(({ id }) => problems.has(id));
    if (index >= 0) return t("workflows.step-problem", { step: index + 1, problem: problems.get(steps[index].id)! });
    if (checks.hasProblem) return t("core.tool.check-fields");
    if (files.items.length === 0) return t("workflows.missing-files");
    if (wrong) return t("workflows.wrong-files", { name: wrong.name });
    if (first?.tool === "merge" && files.items.length < 2) {
      return t("workflows.step-problem", { step: 1, problem: t("workflows.needs-files") });
    }
    for (const { id, step, problem } of asking) {
      if (!secrets[id]) return t("workflows.missing-secret", { step });
      if (problem) return problem;
    }
    return locked.some(({ id }) => !passwords[id]) ? t("core.error.password-needed") : undefined;
  }

  function plan(): BatchPlan<RunItem> {
    const { items } = files;
    const together =
      items.length > 1
        ? t("workflows.together-name", { name: items[0].name, count: items.length - 1 })
        : (items[0]?.name ?? "");
    return {
      items: isTogether
        ? [{ id: "together", name: together, files: items }]
        : items.map((item) => ({ id: item.id, name: item.name, files: [item] })),
      requestPermit: isUploading
        ? (left, signal) => {
            const sent = left.flatMap((item) => item.files);
            return permitFor(
              tool.title,
              sent.map(({ file }) => toInputFile({ file })),
              {
                hasPassword: sent.some(({ id }) => Boolean(passwords[id])),
                steps: uploading.map((step) => toolOf(step.tool).title),
              },
            )(signal);
          }
        : undefined,
      run: (item, context) =>
        runWorkflow(
          steps,
          item.files.map(({ id, file }) => ({ file, password: passwords[id] || undefined })),
          locale,
          context,
          secrets,
        ),
    };
  }

  function startOver() {
    files.close();
    setPasswords({});
    setAsked(new Set());
    setSecrets({});
    batch.reset();
  }

  const selectedTitle =
    selected && t("workflows.step", { step: steps.indexOf(selected) + 1, tool: localized(toolOf(selected.tool).title) });
  const settings = selected && (
    <div key={selected.id} className="grid gap-4">
      {createElement(stepOf(selected.tool).Form, {
        settings: selected.settings,
        onChange: (next) =>
          edit(
            {
              steps: steps.map((step) =>
                step.id === selected.id ? { ...step, settings: { ...step.settings, ...next } } : step,
              ),
            },
            `${selected.id} ${Object.keys(next).join(" ")}`,
          ),
        pageCount: undefined,
        checks,
        isDisabled: isLocked,
      })}
    </div>
  );
  const isIdle = batch.status === "idle" && !batch.error;

  return (
    <AppPage>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-192 flex-1 flex-col px-4 pt-4 outline-none md:px-6 md:pt-8 lg:max-w-7xl lg:px-8"
      >
        <ToolHeader
          {...header}
          look="page"
          history={{
            canUndo: history.canUndo && !isLocked,
            canRedo: history.canRedo && !isLocked,
            onUndo: history.undo,
            onRedo: history.redo,
          }}
        />
        <p className="mt-1 text-text-2">{localized(tool.description)}</p>
        <div className="mt-4 flex min-w-0 flex-1 gap-8 pb-6">
          <div className="grid min-w-0 flex-1 content-start gap-6">
            <div>
              <Button icon={FolderOpen} onPress={() => setListOpen(true)} isDisabled={isLocked}>
                {workflows.length > 0
                  ? t("workflows.list-count", { count: workflows.length })
                  : t("workflows.list")}
              </Button>
            </div>
            <TextField
              label={t("workflows.name")}
              value={draft.name}
              onChange={(name) => {
                setNameError(undefined);
                edit({ name: name.slice(0, MAX_NAME) }, "name");
              }}
              error={nameError}
              isDisabled={isLocked}
            />
            <section className="grid gap-2">
              <h2 className="font-semibold">{t("workflows.steps")}</h2>
              {steps.length === 0 ? (
                <p className="text-text-2">{t("workflows.empty")}</p>
              ) : (
                <StepRows
                  steps={steps}
                  selectedId={selectedId}
                  problems={problems}
                  isDisabled={isLocked}
                  onSelect={select}
                  onMove={(from, to) => edit({ steps: moveItem([...steps], from, to) })}
                  onRemove={(id) => {
                    edit({ steps: steps.filter((step) => step.id !== id) });
                    if (id === selectedId) select(null);
                  }}
                />
              )}
              {steps.length < MAX_STEPS ? (
                <div>
                  <Button icon={Plus} onPress={() => setAdding(true)} isDisabled={isLocked}>
                    {t("workflows.add")}
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-text-2">{t("workflows.add-full", { count: MAX_STEPS })}</p>
              )}
            </section>
            <section className="grid gap-2">
              <h2 className="font-semibold">{t("workflows.files")}</h2>
              {firstTool ? (
                <StepFiles
                  key={firstTool.id}
                  tool={{ id: tool.id, accept: firstTool.accept, multiple: true }}
                  files={files}
                  work={{ batch, isLocked }}
                  onStartOver={startOver}
                  onMove={isTogether ? files.move : undefined}
                  types={t("workflows.types", {
                    types: firstTool.accept
                      .filter((type) => type.startsWith("."))
                      .map((type) => type.slice(1).toUpperCase())
                      .join(", "),
                  })}
                />
              ) : (
                <p className="text-text-2">{t("workflows.files-after")}</p>
              )}
              {isTogether && files.isSeveral && (
                <p className="text-sm text-text-2">{t("workflows.together")}</p>
              )}
              {isUploading && files.isSeveral && (
                <p className="text-sm text-text-2">{t("core.batch.server")}</p>
              )}
              {locked.map(({ id, name }) => (
                <PasswordField
                  key={id}
                  label={t("core.batch.password", { name })}
                  value={passwords[id] ?? ""}
                  onChange={(password) => setPasswords((current) => ({ ...current, [id]: password }))}
                  isDisabled={isLocked}
                />
              ))}
              {files.items.length > 0 &&
                asking.map(({ id, label, help, problem }) => (
                  <PasswordField
                    key={id}
                    label={label}
                    help={help}
                    error={problem ?? undefined}
                    value={secrets[id] ?? ""}
                    onChange={(secret) => setSecrets((current) => ({ ...current, [id]: secret }))}
                    isDisabled={isLocked}
                  />
                ))}
            </section>
          </div>
          {!isNarrow && (
            <aside
              aria-label={selectedTitle ?? t("core.ui.options")}
              className="w-80 shrink-0 self-start rounded-md border border-border bg-surface p-6"
            >
              {settings ? (
                <>
                  <h2 className="mb-4 text-lg font-semibold">{selectedTitle}</h2>
                  {settings}
                </>
              ) : (
                <p className="text-text-2">{t("workflows.choose-step")}</p>
              )}
            </aside>
          )}
        </div>
        <BottomBar className="-mx-4 mt-auto px-4 md:mx-0 md:bg-bg md:px-0">
          <div className="grid gap-2">
            {status && <StatusLine {...status} />}
            <div className="flex items-end gap-2">
              {isIdle && (
                <Button className="min-h-12" onPress={save}>
                  {t("workflows.save")}
                </Button>
              )}
              <div className="min-w-0 flex-1">
                <BatchAction
                  tool={tool}
                  batch={{ ...batch, retry: () => batch.retry(plan()) }}
                  label={t("workflows.run")}
                  missing={missing()}
                  onRun={() => batch.start(plan())}
                  doneTitle={isTogether || !files.isSeveral ? t("workflows.done-one") : undefined}
                  note={isUploading ? t("core.server.deleted") : undefined}
                  zipName={draft.name.trim() ? sanitizeFileName(draft.name, tool.id, "") : undefined}
                  hasNext={steps.at(-1) === undefined || stepOf(steps.at(-1)!.tool).place !== "last"}
                  onStartOver={startOver}
                />
              </div>
            </div>
          </div>
        </BottomBar>
      </main>
      {isNarrow && settings && (
        <Dialog title={selectedTitle!} isOpen onOpenChange={() => select(null)} kind="sheet">
          {settings}
        </Dialog>
      )}
      <AddStepDialog
        isOpen={isAdding}
        onOpenChange={setAdding}
        tools={nextTools(steps, available)}
        onAdd={add}
      />
      <SavedDialog isOpen={isListOpen} onOpenChange={setListOpen} onOpen={open} />
    </AppPage>
  );
}
