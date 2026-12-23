import { CircleDot, List, PenLine, SquareCheck, SquareChevronDown, TextCursorInput } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useState } from "react";

import { cn } from "../../lib/cn";
import { formatPages } from "../../pdf/copyWarnings";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { EditorLayout } from "../../ui/layouts/EditorLayout";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { Icon, type IconComponent } from "../../ui/primitives/Icon";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { EditorStage } from "../shared/editor/EditorStage";
import { PageObjects } from "../shared/editor/PageObjects";
import { useEditorObjects } from "../shared/editor/useEditorObjects";
import { useEditorView } from "../shared/editor/useEditorView";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { StartOverDialog } from "../shared/StartOverDialog";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useMainFocus } from "../shared/useMainFocus";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useFullScreenMenu, useToolHeader } from "../shared/useToolHeader";
import { useToolJob } from "../shared/useToolJob";
import { FieldSettings } from "./FieldSettings";
import { countFields, FIELD_KINDS, type FieldObject, isNameTaken, newFields, type NewFieldKind, nextChoice, problemOf, toNewFields } from "./fields";
import { type CreateFormInput, type CreateFormMessages, createFormOperation, FIELD_LIMITS } from "./operation";
import tool from "./tool";

const execution: Execution<CreateFormInput> = { kind: "local", local: createFormOperation };

const ICONS: Record<NewFieldKind, IconComponent> = {
  text: TextCursorInput, checkbox: SquareCheck, radio: CircleDot, dropdown: SquareChevronDown, list: List, signature: PenLine,
};

const NONE: readonly string[] = [];

/** Names of the fields that the file has already. */
function useExistingNames(document: PDFDocumentProxy | null): readonly string[] {
  const [found, setFound] = useState<{ document: PDFDocumentProxy; names: readonly string[] } | null>(null);
  useEffect(() => {
    let isCurrent = true;
    document?.getFieldObjects().then(
      (fields) => {
        if (isCurrent) setFound({ document, names: Object.keys(fields ?? {}) });
      },
      // The operation checks the names again.
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, [document]);
  return found && found.document === document ? found.names : NONE;
}

export default function CreateFormTool() {
  const { t, text } = useI18n<CreateFormMessages>();
  const strings = useStrings();
  const [isAsking, setAsking] = useState(false);
  const { source, admission, close } = usePdfSource();
  const editor = useEditorObjects<FieldObject>();
  const { objects, selected } = editor;
  const view = useEditorView(source, () => editor.select(null));
  const taken = useExistingNames(view.preview.document);
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_form"));
  const job = useToolJob(execution, { changes: [objects, name.fileName], hasEdits: objects.length > 0 });
  const isLocked = job.isProcessing;
  useMainFocus(source);

  const header = useToolHeader(tool);
  const menu = useFullScreenMenu(
    objects.length > 0
      ? [{ id: "fields", items: [{ id: "clear", label: t("create-form.clear"), tone: "danger", isDisabled: isLocked, onAction: editor.clear }] }]
      : [],
    () => (job.isUnsaved ? setAsking(true) : startOver()),
  );

  function startOver() {
    close();
    editor.reset();
    view.reset();
    name.reset();
    job.reset();
  }

  if (!source) {
    return (
      <ToolPage tool={tool} isEmpty action={null}>
        <div className="grid min-w-0 gap-4">
          <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={false} />
          <p className="text-sm text-text-2">{t("create-form.note")}</p>
        </div>
      </ToolPage>
    );
  }

  const choiceOf = (number: number) => t("create-form.new-choice", { number });
  const add = (kind: NewFieldKind) => {
    const added = newFields(kind, {
      objects, taken, pageIndex: view.pageIndex, page: view.size, choiceOf,
      nameOf: (number) => t(`create-form.name.${kind}`, { number }),
    });
    editor.add(added);
    editor.select(added[0].id);
  };
  const showChange = (pageIndex: number | null) => {
    if (pageIndex !== null) view.setPage(pageIndex + 1);
  };
  const run = () => {
    // Phones need the room for the result.
    editor.select(null);
    job.run({ file: toInputFile(source), fields: toNewFields(objects), outputName: name.fileName });
  };
  const labelOf = ({ kind, name: own, choice }: FieldObject) =>
    kind === "radio"
      ? t("create-form.mark-choice", { name: own, choice })
      : t("create-form.mark", { kind: t(`create-form.tool.${kind}`), name: own });

  const count = countFields(objects);
  const problem = problemOf(objects, taken);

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
              canUndo: editor.canUndo && !isLocked,
              canRedo: editor.canRedo && !isLocked,
              onUndo: () => showChange(editor.undo()),
              onRedo: () => showChange(editor.redo()),
            }}
          />
        }
        tools={FIELD_KINDS.map((id) => ({ id, label: t(`create-form.tool.${id}`), icon: ICONS[id] }))}
        onToolChange={(id) => {
          if (!isLocked) add(id as NewFieldKind);
        }}
        properties={
          selected && !isLocked
            ? {
                title: t(`create-form.tool.${selected.kind}`),
                onClose: () => editor.select(null),
                content: (
                  <FieldSettings
                    object={selected}
                    page={view.size}
                    isNameTaken={isNameTaken(selected, objects, taken)}
                    onChange={(patch, group) =>
                      editor.changeAll((object) => (object.field === selected.field ? { ...object, ...patch } : object), group)
                    }
                    onChangeOne={(patch, group) => editor.change(selected.id, patch, group)}
                    onAddChoice={() => editor.add([nextChoice(selected, objects, view.size, choiceOf)])}
                    onRemove={() => editor.remove(selected.id)}
                  />
                ),
              }
            : null
        }
        settings={{
          title: strings.options,
          content: (
            <>
              <p className="text-sm text-text-2">
                {count > 0
                  ? t("create-form.count", { count, pages: formatPages(objects.map(({ pageIndex }) => pageIndex + 1)) })
                  : t("create-form.nothing")}
              </p>
              {taken.length > 0 && <p className="text-sm text-text-2">{t("create-form.existing", { count: taken.length })}</p>}
              <OutputNameField name={name} isDisabled={isLocked} />
              <p className="text-sm text-text-2">{t("create-form.note")}</p>
            </>
          ),
        }}
        action={
          <JobAction
            tool={tool}
            job={job}
            label={t("create-form.submit")}
            missing={problem ? text(problem) : undefined}
            onRun={run}
            doneTitle={t("create-form.done", { count })}
            onStartOver={startOver}
          />
        }
      >
        <EditorStage view={view}>
          <PageObjects
            page={view.size}
            objects={objects.filter(({ pageIndex }) => pageIndex === view.pageIndex)}
            selectedId={selected?.id ?? null}
            onSelect={editor.select}
            onChange={(id, box, group) => editor.change(id, { box }, group)}
            onRemove={editor.remove}
            label={labelOf}
            minimum={FIELD_LIMITS.side}
            isDisabled={isLocked}
          >
            {(object) => <FieldLook object={object} pageWidth={view.size.width} />}
          </PageObjects>
        </EditorStage>
      </EditorLayout>
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={startOver} />
    </>
  );
}

/** Pages are white in every theme, so the colours are fixed. */
function FieldLook({ object: { kind, name, box }, pageWidth }: { object: FieldObject; pageWidth: number }) {
  const isSmall = kind === "checkbox" || kind === "radio";
  return (
    <div
      className={cn(
        "flex size-full items-start gap-[0.4em] overflow-hidden border border-[#5b6472] bg-[#eef3fb] px-[0.4em] leading-[1.6] text-[#333b47]",
        kind === "radio" && "rounded-full",
      )}
      style={{ fontSize: `${(Math.min(11, box.height * 0.6) / pageWidth) * 100}cqw` }}
    >
      {!isSmall && (
        <>
          <span className="min-w-0 flex-1 truncate">{name}</span>
          {kind === "dropdown" && <Icon icon={SquareChevronDown} className="size-[1.6em] text-[#333b47]" />}
        </>
      )}
    </div>
  );
}
