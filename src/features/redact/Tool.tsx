import { MousePointer2, Search, SquareDashed } from "lucide-react";
import { useState } from "react";

import { formatPages } from "../../pdf/copyWarnings";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { EditorLayout } from "../../ui/layouts/EditorLayout";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { Segmented } from "../../ui/primitives/Segmented";
import { MoreSettings } from "../../ui/primitives/SettingsPanel";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { BoxFields } from "../shared/editor/BoxFields";
import { type Box, centeredBox } from "../shared/editor/boxMath";
import { copyToPages } from "../shared/editor/copyToPages";
import { EditorStage } from "../shared/editor/EditorStage";
import { PageObjects } from "../shared/editor/PageObjects";
import { type EditorObject, useEditorObjects } from "../shared/editor/useEditorObjects";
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
import { type RedactInput, type RedactMessages, redactOperation } from "./operation";
import { type FoundPlace, SearchDialog } from "./SearchDialog";
import tool from "./tool";

const execution: Execution<RedactInput> = { kind: "local", local: redactOperation };

const SHARPNESS = ["100", "200", "300"] as const;
/** Size of an area that is added without drawing, in points. */
const NEW_AREA = { width: 200, height: 40 };

const isSamePlace = (a: Box, b: Box) =>
  (["x", "y", "width", "height"] as const).every((side) => Math.abs(a[side] - b[side]) < 1);

export default function RedactTool() {
  const { t } = useI18n<RedactMessages>();
  const strings = useStrings();
  const [mode, setMode] = useState<"draw" | "select">("draw");
  const [isSearching, setSearching] = useState(false);
  const [isConfirming, setConfirming] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [sharpness, setSharpness] = useState<(typeof SHARPNESS)[number]>("200");
  const [foundCount, setFoundCount] = useState<number | null>(null);
  const { source, admission, close } = usePdfSource();
  const editor = useEditorObjects<EditorObject>();
  const { objects, selected } = editor;
  const view = useEditorView(source, () => editor.select(null));
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_redacted"));
  const job = useToolJob(execution, { changes: [objects, sharpness, name.fileName], hasEdits: objects.length > 0 });
  const isLocked = job.isProcessing;
  useMainFocus(source);

  const header = useToolHeader(tool);
  const menu = useFullScreenMenu(
    objects.length > 0
      ? [{ id: "areas", items: [{ id: "clear", label: t("redact.clear"), tone: "danger", isDisabled: isLocked, onAction: editor.clear }] }]
      : [],
    () => (job.isUnsaved ? setAsking(true) : startOver()),
  );

  function startOver() {
    close();
    editor.reset();
    view.reset();
    name.reset();
    job.reset();
    setMode("draw");
    setSharpness("200");
    setFoundCount(null);
  }

  if (!source) {
    return (
      <ToolPage tool={tool} isEmpty action={null}>
        <div className="grid min-w-0 gap-4">
          <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={false} />
          <p className="text-sm text-text-2">{t("redact.intro")}</p>
        </div>
      </ToolPage>
    );
  }

  const add = (boxes: readonly FoundPlace[]) => {
    setFoundCount(null);
    editor.add(boxes.map((place) => ({ id: crypto.randomUUID(), ...place })));
  };
  const addInMiddle = () => {
    const { width, height } = view.size;
    const box = centeredBox({ x: width / 2, y: height / 2 }, NEW_AREA, view.size);
    add([{ pageIndex: view.pageIndex, box }]);
  };
  const addToAllPages = async (object: EditorObject) => {
    if (view.preview.document) editor.add(await copyToPages(view.preview.document, object));
  };
  const addFound = (places: FoundPlace[]) => {
    const added = places.filter(({ pageIndex, box }) =>
      !objects.some((object) => object.pageIndex === pageIndex && isSamePlace(object.box, box)));
    if (added.length === 0) return 0;
    add(added);
    editor.select(null);
    setFoundCount(added.length);
    view.setPage(added[0].pageIndex + 1);
    return added.length;
  };
  const showChange = (pageIndex: number | null) => {
    setFoundCount(null);
    if (pageIndex !== null) view.setPage(pageIndex + 1);
  };
  const run = () => {
    // Phones need the room for the result.
    editor.select(null);
    job.run({
      file: toInputFile(source),
      areas: objects.map(({ pageIndex, box }) => ({ pageIndex, ...box })),
      dpi: Number(sharpness),
      outputName: name.fileName,
    });
  };

  const count = objects.length;
  const pages = formatPages(objects.map(({ pageIndex }) => pageIndex + 1));
  const numbers = new Map(objects.map(({ id }, index) => [id, index + 1]));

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
        tools={[
          { id: "draw", label: t("redact.tool.draw"), icon: SquareDashed },
          { id: "select", label: t("redact.tool.select"), icon: MousePointer2 },
          { id: "search", label: t("redact.tool.search"), icon: Search },
        ]}
        activeTool={isSearching ? "search" : mode}
        onToolChange={(id) => {
          if (isLocked) return;
          if (id === "search") setSearching(true);
          else setMode(id as typeof mode);
        }}
        properties={
          selected && !isLocked
            ? {
                title: t("redact.area-title"),
                onClose: () => editor.select(null),
                content: (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <Button tone="danger" onPress={() => editor.remove(selected.id)}>
                        {t("redact.unmark")}
                      </Button>
                      {source.pageCount > 1 && (
                        <Button onPress={() => void addToAllPages(selected)}>{t("core.editor.add-to-all")}</Button>
                      )}
                    </div>
                    <MoreSettings title={t("core.editor.place")}>
                      <BoxFields
                        key={selected.id}
                        box={selected.box}
                        page={view.size}
                        onChange={(box) => editor.change(selected.id, { box }, `fields-${selected.id}`)}
                      />
                    </MoreSettings>
                  </>
                ),
              }
            : null
        }
        settings={{
          title: strings.options,
          content: (
            <>
              <p className="text-sm text-text-2">
                {count > 0 ? t("redact.marked", { count, pages }) : t("redact.nothing-marked")}
              </p>
              <div>
                <Button onPress={addInMiddle} isDisabled={isLocked}>
                  {t("redact.add-area")}
                </Button>
              </div>
              <Segmented
                label={t("redact.sharpness")}
                value={sharpness}
                onChange={setSharpness}
                isDisabled={isLocked}
                options={SHARPNESS.map((id) => ({ id, label: t(`redact.sharpness.${id}`) }))}
              />
              <p className="-mt-2 text-sm text-text-2">{t("redact.sharpness-help")}</p>
              <OutputNameField name={name} isDisabled={isLocked} />
              <p className="text-sm text-text-2">{t("redact.intro")}</p>
            </>
          ),
        }}
        action={
          <JobAction
            tool={tool}
            job={job}
            label={count > 0 ? t("redact.submit", { count }) : t("redact.submit-none")}
            missing={count > 0 ? undefined : t("redact.missing")}
            status={foundCount === null ? undefined : { text: t("redact.search.found", { count: foundCount }) }}
            onRun={() => setConfirming(true)}
            doneTitle={t("redact.done", { count })}
            note={t("redact.check")}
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
            label={({ id }) => t("redact.area", { number: numbers.get(id) ?? 0 })}
            // Not solid, so that a mark cannot be mistaken for removed content. White around
            // the black line keeps it visible on dark pages.
            className="bg-black/15 ring-1 ring-white outline-2 outline-black"
            onDraw={mode === "draw" ? (box) => add([{ pageIndex: view.pageIndex, box }]) : undefined}
            isDisabled={isLocked}
          />
        </EditorStage>
      </EditorLayout>
      <SearchDialog
        document={view.preview.document}
        isOpen={isSearching}
        onOpenChange={setSearching}
        onFound={addFound}
      />
      <Dialog
        role="alertdialog"
        title={t("redact.confirm.title", { count })}
        isOpen={isConfirming}
        onOpenChange={setConfirming}
        footer={
          <>
            <Button onPress={() => setConfirming(false)}>{t("core.ui.cancel")}</Button>
            <Button
              tone="danger"
              onPress={() => {
                setConfirming(false);
                run();
              }}
            >
              {t("redact.confirm.action")}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <p>{t("redact.confirm.text")}</p>
          <p>{t("redact.confirm.pages", { pages })}</p>
        </div>
      </Dialog>
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={startOver} />
    </>
  );
}
