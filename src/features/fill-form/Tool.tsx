import { useEffect, useRef, useState } from "react";

import { formatPages } from "../../pdf/copyWarnings";
import type { FormDataFormat } from "../../pdf/formData";
import type { FieldValue } from "../../pdf/formFields";
import { readDataOutput } from "../../pdf/jobData";
import { suffixedFileName } from "../../pdf/naming";
import { toJobErrorInfo } from "../../platform/errors";
import { useI18n } from "../../platform/i18n";
import type { JobOutput } from "../../platform/job";
import type { Execution } from "../../platform/runner";
import { EditorLayout } from "../../ui/layouts/EditorLayout";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { useHasNoSidePanel } from "../../ui/lib/useMediaQuery";
import { StatusLine, type StatusLineProps } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { EditorStage } from "../shared/editor/EditorStage";
import { useEditorView } from "../shared/editor/useEditorView";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { routeOptionOrNone } from "../shared/routeParam";
import { saveFile } from "../shared/saveFile";
import { SourceFile } from "../shared/SourceFile";
import { StartOverDialog } from "../shared/StartOverDialog";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileReading } from "../shared/useFileReading";
import { useHistory } from "../shared/useHistory";
import { useMainFocus } from "../shared/useMainFocus";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useFullScreenMenu, useToolHeader } from "../shared/useToolHeader";
import { useToolJob } from "../shared/useToolJob";
import { ExportDialog, ImportDialog } from "./DataDialogs";
import { FieldControl } from "./FieldControl";
import { type FillFormInput, type FillFormMessages, fillFormOperation, type FormReport, readFormOperation, type ReportedField } from "./operation";
import { PageFields } from "./PageFields";
import { type TaskResult, useFormTasks } from "./tasks";
import tool from "./tool";
import { useFieldLabel } from "./useFieldLabel";
import { changedValues, countChanges, emptyRequired, type Spot, spotsOf, valueOf, type Values } from "./values";

const execution: Execution<FillFormInput> = { kind: "local", local: fillFormOperation };
const parseReport = (output: JobOutput) => readDataOutput<FormReport>(output);
const NO_FIELDS: readonly ReportedField[] = [];
const NO_VALUES: Values = {};
const ACTIONS = ["reset", "export", "import"] as const;
type Action = (typeof ACTIONS)[number];

export default function FillFormTool() {
  const { t, text } = useI18n<FillFormMessages>();
  const strings = useStrings();
  const isNarrow = useHasNoSidePanel();
  const labelOf = useFieldLabel();
  const [isAsking, setAsking] = useState(false);
  const [dialog, setDialog] = useState<"import" | "export" | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusLineProps>();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [entry, setEntry] = useState<"first" | "last" | null>(null);
  const { source, admission, close } = usePdfSource();
  const reading = useFileReading(readFormOperation, source?.file ?? null, parseReport);
  const history = useHistory<Values>(NO_VALUES);
  const values = history.present;
  const tasks = useFormTasks();
  const view = useEditorView(source, () => {
    setActiveId(null);
    setEntry(null);
  });
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_filled"));
  const fields = reading.data?.fields ?? NO_FIELDS;
  const changes = changedValues(fields, values);
  const count = Object.keys(changes).length;
  const job = useToolJob(execution, { changes: [values, name.fileName], hasEdits: count > 0 });
  const isLocked = job.isProcessing || isBusy;
  useMainFocus(source);

  const apply = (next: Values, group?: string) => {
    setStatus(undefined);
    history.change(next, group);
  };
  /** The task returns what to do with its answer, which is dropped if the file was closed meanwhile. */
  const openFile = useRef(source);
  useEffect(() => {
    openFile.current = source;
  }, [source]);
  const attempt = async (task: () => Promise<() => void>, onError: (text: string) => void) => {
    const isCurrent = () => openFile.current === source;
    setBusy(true);
    setProblem(null);
    try {
      const finish = await task();
      if (isCurrent()) finish();
    } catch (error) {
      if (isCurrent()) onError(text(toJobErrorInfo(error).message));
    } finally {
      setBusy(false);
    }
  };
  const show = ({ values: next, warnings }: TaskResult, said: (count: number) => string) => {
    const changed = countChanges(fields, values, next);
    if (changed > 0) history.change(next);
    setActiveId(null);
    setStatus({ text: [said(changed), ...warnings.map(text)].join(" "), tone: warnings.length > 0 ? "warning" : "default" });
  };
  const reset = () => {
    if (!source) return;
    void attempt(
      async () => {
        const result = await tasks.reset(toInputFile(source));
        return () => show(result, (changed) => (changed > 0 ? t("fill-form.reset.done", { count: changed }) : t("fill-form.reset.none")));
      },
      (message) => setStatus({ text: message, tone: "error" }),
    );
  };
  const importData = (file: File) => {
    if (!source) return;
    void attempt(async () => {
      const result = await tasks.import(toInputFile(source), toInputFile({ file }));
      return () => {
        show(result, (changed) => t("fill-form.import.done", { count: changed }));
        setDialog(null);
      };
    }, setProblem);
  };
  const exportData = (format: FormDataFormat) => {
    if (!source) return;
    void attempt(async () => {
      const { files: [file], warnings = [] } = await tasks.export(toInputFile(source), changes, format);
      return () => {
        saveFile(file.name, file.blob);
        setDialog(null);
        setStatus({ text: [t("fill-form.export.done"), ...warnings.map(text)].join(" "), tone: warnings.length > 0 ? "warning" : "default" });
      };
    }, setProblem);
  };
  const perform = (action: Action) => {
    setProblem(null);
    if (action === "reset") reset();
    else setDialog(action);
  };

  // An address such as `?action=export` asks for one step as soon as the form is open.
  const performed = useRef<FormReport | null>(null);
  const performLatest = useRef(perform);
  useEffect(() => {
    performLatest.current = perform;
  });
  useEffect(() => {
    if (!reading.data || performed.current === reading.data) return;
    performed.current = reading.data;
    const action = reading.data.status === "form" ? routeOptionOrNone("action", ACTIONS) : undefined;
    if (action) performLatest.current(action);
  }, [reading.data]);

  const header = useToolHeader(tool);
  const menu = useFullScreenMenu(
    [{ id: "data", items: ACTIONS.map((id) => ({ id, label: t(`fill-form.menu.${id}`), isDisabled: isLocked, onAction: () => perform(id) })) }],
    () => (job.isUnsaved ? setAsking(true) : startOver()),
  );

  function startOver() {
    close();
    history.reset(NO_VALUES);
    view.reset();
    name.reset();
    job.reset();
    setDialog(null);
    setStatus(undefined);
    setActiveId(null);
  }

  if (!source || reading.data?.status !== "form") {
    const refusal = reading.error
      ? text(reading.error.message)
      : reading.data && t(reading.data.status === "none" ? "fill-form.error.no-fields" : "fill-form.error.xfa");
    return (
      <ToolPage tool={tool} isEmpty={!source} action={null}>
        <div className="grid min-w-0 gap-2">
          {source && <SourceFile source={source} onRemove={startOver} />}
          {source && <StatusLine tone={refusal ? "error" : "default"} text={refusal ?? t("fill-form.reading")} />}
          <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
        </div>
      </ToolPage>
    );
  }

  const spots = spotsOf(fields);
  const change = (field: ReportedField, value: FieldValue) => apply({ ...values, [field.name]: value }, `field-${field.name}`);
  const activeIndex = spots.findIndex(({ id }) => id === activeId);
  const active = activeIndex >= 0 ? spots[activeIndex] : null;
  const openSpot = (spot: Spot) => {
    view.setPage(spot.place.pageIndex + 1);
    setActiveId(spot.id);
  };
  /** From field to field: the boxes of one question count once. */
  const neighbour = (step: 1 | -1): Spot | undefined => {
    let index = activeIndex + step;
    while (active && spots[index]?.field === active.field) index += step;
    return spots[index];
  };
  const leavePage = (step: 1 | -1) => {
    const pages = [...new Set(spots.map(({ place }) => place.pageIndex))];
    const next = pages[pages.indexOf(view.pageIndex) + step];
    if (next === undefined) return false;
    view.setPage(next + 1);
    setEntry(step === 1 ? "first" : "last");
    return true;
  };
  const showStep = (target: Values | undefined, step: () => void) => {
    setStatus(undefined);
    step();
    const moved = spots.find(({ field }) => target && countChanges([field], values, target) > 0);
    if (moved && !moved.field.pages.includes(view.pageIndex)) view.setPage(moved.place.pageIndex + 1);
  };
  const required = emptyRequired(fields, values).length;
  const previous = neighbour(-1);
  const next = neighbour(1);

  return (
    <>
      <CaughtDrops />
      <EditorLayout
        {...view.layout}
        header={
          <ToolHeader
            {...header}
            documentName={source.file.name}
            menu={menu}
            history={{
              canUndo: history.canUndo && !isLocked,
              canRedo: history.canRedo && !isLocked,
              onUndo: () => showStep(history.previous, history.undo),
              onRedo: () => showStep(history.next, history.redo),
            }}
          />
        }
        properties={
          isNarrow && active && !isLocked
            ? {
                title: labelOf({ field: active.field, place: { ...active.place, option: undefined } }),
                onClose: () => setActiveId(null),
                content: (
                  <FieldControl
                    key={active.field.name}
                    field={active.field}
                    value={valueOf(active.field, values)}
                    onChange={(value) => change(active.field, value)}
                    onPrevious={previous && (() => openSpot(previous))}
                    onNext={next && (() => openSpot(next))}
                  />
                ),
              }
            : null
        }
        settings={{
          title: strings.options,
          content: (
            <>
              <div className="grid gap-1 text-sm text-text-2">
                <p>
                  {spots.length > 0
                    ? t("fill-form.count", {
                        count: new Set(spots.map(({ field }) => field.name)).size,
                        pages: formatPages(spots.map(({ place }) => place.pageIndex + 1)),
                      })
                    : t("fill-form.none-shown")}
                </p>
                {count > 0 && <p>{t("fill-form.changed", { count })}</p>}
                {required > 0 && <p>{t("fill-form.required-left", { count: required })}</p>}
              </div>
              {reading.data.isSigned && <StatusLine tone="warning" text={t("fill-form.signed")} />}
              <OutputNameField name={name} isDisabled={isLocked} />
              <p className="text-sm text-text-2">{t("fill-form.editable")}</p>
            </>
          ),
        }}
        action={
          <JobAction
            tool={tool}
            job={job}
            label={t("fill-form.submit")}
            missing={count > 0 ? undefined : t("fill-form.missing")}
            status={status ?? (isNarrow && count === 0 && spots.length > 0 ? { text: t("fill-form.tap") } : undefined)}
            onRun={() => {
              // Phones need the room for the result.
              setActiveId(null);
              setStatus(undefined);
              job.run({ file: toInputFile(source), values: changes, outputName: name.fileName });
            }}
            doneTitle={t("fill-form.done", { count })}
            note={required > 0 ? t("fill-form.required-left", { count: required }) : undefined}
            onStartOver={startOver}
          />
        }
      >
        <EditorStage view={view}>
          <PageFields
            key={view.pageIndex}
            page={view.size}
            spots={spots.filter(({ place }) => place.pageIndex === view.pageIndex)}
            values={values}
            onChange={change}
            isDisabled={isLocked}
            opensControls={isNarrow}
            activeId={activeId}
            onOpen={openSpot}
            onLeave={leavePage}
            entry={entry}
          />
        </EditorStage>
      </EditorLayout>
      <ImportDialog isOpen={dialog === "import"} onClose={() => setDialog(null)} isBusy={isBusy} problem={problem} onFile={importData} />
      <ExportDialog isOpen={dialog === "export"} onClose={() => setDialog(null)} isBusy={isBusy} problem={problem} onExport={exportData} />
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={startOver} />
    </>
  );
}
