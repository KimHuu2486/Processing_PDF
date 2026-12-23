import { Calendar, PenLine, Signature, Type } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { RgbColor } from "../../pdf/color";
import { formatPages } from "../../pdf/copyWarnings";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { EditorLayout } from "../../ui/layouts/EditorLayout";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { Button } from "../../ui/primitives/Button";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { MoreSettings } from "../../ui/primitives/SettingsPanel";
import { TextArea } from "../../ui/primitives/TextArea";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { BoxFields } from "../shared/editor/BoxFields";
import { findFreePlace, type Size } from "../shared/editor/boxMath";
import { copyToPages } from "../shared/editor/copyToPages";
import { EditorStage } from "../shared/editor/EditorStage";
import { PageObjects } from "../shared/editor/PageObjects";
import { loadPageTextFont, measurePageText, PAGE_TEXT_FAMILY } from "../shared/editor/pageText";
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
import { BlobImage } from "./BlobImage";
import { type Ink, loadSignatureFont } from "./ink";
import { type SignInput, type SignMark, type SignMessages, signOperation, TEXT_LINE } from "./operation";
import { SignatureDialog, type SignatureRole } from "./SignatureDialog";
import { fontSizeOf, textBox } from "./textBox";
import tool from "./tool";

const execution: Execution<SignInput> = { kind: "local", local: signOperation };

const TEXT_COLORS = { black: [0, 0, 0], blue: [0.1, 0.25, 0.63] } as const satisfies Record<string, RgbColor>;
type TextColor = keyof typeof TEXT_COLORS;

type Placed = EditorObject &
  (
    | { readonly kind: "image"; readonly role: SignatureRole; readonly ink: Ink }
    | { readonly kind: "text"; readonly text: string; readonly color: TextColor }
  );

const TEXT_SIZE = 12;
/** Largest size of a new signature, in points. */
const INK_SIZE: Record<SignatureRole, Size> = {
  signature: { width: 180, height: 80 },
  initials: { width: 70, height: 45 },
};

export default function SignTool() {
  const { t, locale } = useI18n<SignMessages>();
  const strings = useStrings();
  const [creating, setCreating] = useState<SignatureRole | null>(null);
  const [made, setMade] = useState<readonly Ink[]>([]);
  const [hasSaveFailed, setSaveFailed] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const textField = useRef<HTMLDivElement>(null);
  const { source, admission, close } = usePdfSource();
  const editor = useEditorObjects<Placed>();
  const { objects, selected } = editor;
  const view = useEditorView(source, () => editor.select(null));
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_signed"));
  const job = useToolJob(execution, { changes: [objects, name.fileName], hasEdits: objects.length > 0 });
  const isLocked = job.isProcessing;
  useMainFocus(source);
  // Both fonts load early, so that they are there when the connection is lost.
  useEffect(() => {
    void loadPageTextFont();
    loadSignatureFont().catch(() => {});
  }, []);

  // An empty text is there to be written, so the keyboard goes to its field.
  const emptyId = selected?.kind === "text" && selected.text === "" ? selected.id : null;
  useEffect(() => {
    if (!emptyId) return;
    const timer = setTimeout(() => textField.current?.querySelector("textarea")?.focus());
    return () => clearTimeout(timer);
  }, [emptyId]);

  const header = useToolHeader(tool);
  const menu = useFullScreenMenu([], () => (job.isUnsaved ? setAsking(true) : startOver()));

  function startOver() {
    close();
    editor.reset();
    view.reset();
    name.reset();
    job.reset();
    setMade([]);
    setSaveFailed(false);
  }

  if (!source) {
    return (
      <ToolPage tool={tool} isEmpty action={null}>
        <div className="grid min-w-0 gap-4">
          <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={false} />
          <p className="text-sm text-text-2">{t("sign.note")}</p>
        </div>
      </ToolPage>
    );
  }

  const freePlace = (size: Size) =>
    findFreePlace(size, view.size, objects.filter(({ pageIndex }) => pageIndex === view.pageIndex).map(({ box }) => box));
  const place = (ink: Ink) => {
    const role = creating ?? "signature";
    const limit = INK_SIZE[role];
    const scale = Math.min(limit.width / ink.width, limit.height / ink.height);
    const box = freePlace({ width: ink.width * scale, height: ink.height * scale });
    if (!made.includes(ink)) setMade([...made, ink]);
    setCreating(null);
    editor.add([{ id: crypto.randomUUID(), pageIndex: view.pageIndex, box, kind: "image", role, ink }]);
  };
  const sizedText = (text: string, size: number, at: { x: number; y: number }) =>
    textBox(text, size, at, view.size, measurePageText, t("sign.new-text"));
  const addText = async (text: string) => {
    // The box is as wide as the text, which takes the right font to measure.
    await loadPageTextFont();
    const box = freePlace(sizedText(text, TEXT_SIZE, { x: 0, y: 0 }));
    editor.add([{ id: crypto.randomUUID(), pageIndex: view.pageIndex, box, kind: "text", text, color: "black" }]);
  };
  const addDate = () =>
    addText(new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date()));
  const addToAllPages = async (object: Placed) => {
    if (!view.preview.document) return;
    editor.add(await copyToPages(view.preview.document, object, objects));
    editor.select(object.id);
  };
  const showChange = (pageIndex: number | null) => {
    if (pageIndex !== null) view.setPage(pageIndex + 1);
  };
  const run = () => {
    // Phones need the room for the result.
    editor.select(null);
    const inks = [...new Set(objects.flatMap((object) => (object.kind === "image" ? [object.ink] : [])))];
    job.run({
      file: toInputFile(source),
      images: inks.map(({ blob }, index) => ({ id: `ink-${index}`, name: `${index + 1}.png`, blob })),
      marks: objects.map((object): SignMark => ({
        pageIndex: object.pageIndex,
        ...object.box,
        ...(object.kind === "image"
          ? { kind: "image", image: inks.indexOf(object.ink) }
          : { kind: "text", text: object.text, color: TEXT_COLORS[object.color] }),
      })),
      outputName: name.fileName,
    });
  };

  const count = objects.length;
  const numbers = new Map<string, number>();
  for (const role of ["signature", "initials"] as const) {
    objects.filter((object) => object.kind === "image" && object.role === role).forEach(({ id }, index) => numbers.set(id, index + 1));
  }
  const labelOf = (object: Placed) =>
    object.kind === "text"
      ? t("sign.mark.text", { text: object.text })
      : t(`sign.mark.${object.role}`, { number: numbers.get(object.id) ?? 0 });
  const missing = () => {
    if (count === 0) return t("sign.missing");
    return objects.some((object) => object.kind === "text" && !object.text.trim()) ? t("sign.missing-text") : undefined;
  };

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
          { id: "signature", label: t("sign.tool.signature"), icon: Signature },
          { id: "initials", label: t("sign.tool.initials"), icon: PenLine },
          { id: "date", label: t("sign.tool.date"), icon: Calendar },
          { id: "text", label: t("sign.tool.text"), icon: Type },
        ]}
        activeTool={creating ?? ""}
        onToolChange={(id) => {
          if (isLocked) return;
          if (id === "date") void addDate();
          else if (id === "text") void addText("");
          else setCreating(id as SignatureRole);
        }}
        properties={
          selected && !isLocked
            ? {
                title: t(selected.kind === "text" ? "sign.title.text" : `sign.title.${selected.role}`),
                onClose: () => editor.select(null),
                content: (
                  <>
                    {selected.kind === "text" && (
                      <div ref={textField}>
                        <TextArea
                          key={selected.id}
                          label={t("sign.text")}
                          rows={2}
                          value={selected.text}
                          onChange={(text) =>
                            editor.change(
                              selected.id,
                              { text, box: sizedText(text, fontSizeOf(selected.text, selected.box), selected.box) },
                              `text-${selected.id}`,
                            )
                          }
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button tone="danger" onPress={() => editor.remove(selected.id)}>
                        {t("core.editor.remove")}
                      </Button>
                      {source.pageCount > 1 && (
                        <Button onPress={() => void addToAllPages(selected)}>{t("core.editor.add-to-all")}</Button>
                      )}
                    </div>
                    {selected.kind === "text" && (
                      <>
                        <NumberField
                          key={`size-${selected.id}`}
                          label={t("sign.font-size")}
                          value={fontSizeOf(selected.text, selected.box)}
                          min={4}
                          max={144}
                          onChange={(size) =>
                            editor.change(selected.id, { box: sizedText(selected.text, size, selected.box) }, `size-${selected.id}`)
                          }
                        />
                        <Segmented
                          label={t("sign.color")}
                          value={selected.color}
                          onChange={(color) => editor.change(selected.id, { color })}
                          options={(["black", "blue"] as const).map((id) => ({ id, label: t(`sign.color.${id}`) }))}
                        />
                      </>
                    )}
                    <MoreSettings title={t("core.editor.place")}>
                      <BoxFields
                        key={selected.id}
                        box={selected.box}
                        page={view.size}
                        keepsAspect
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
                {count > 0
                  ? t("sign.count", { count, pages: formatPages(objects.map(({ pageIndex }) => pageIndex + 1)) })
                  : t("sign.nothing-placed")}
              </p>
              <OutputNameField name={name} isDisabled={isLocked} />
              <p className="text-sm text-text-2">{t("sign.note")}</p>
            </>
          ),
        }}
        action={
          <JobAction
            tool={tool}
            job={job}
            label={t("sign.submit")}
            missing={missing()}
            status={hasSaveFailed ? { text: t("sign.saved.failed"), tone: "warning" } : undefined}
            onRun={run}
            doneTitle={t("sign.done")}
            note={t("sign.note")}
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
            keepsAspect={() => true}
            isDisabled={isLocked}
          >
            {(object) =>
              object.kind === "image" ? (
                <BlobImage blob={object.ink.blob} className="pointer-events-none size-full" />
              ) : (
                <div
                  className="overflow-visible whitespace-pre"
                  style={{
                    fontFamily: `"${PAGE_TEXT_FAMILY}", sans-serif`,
                    fontSize: `${(fontSizeOf(object.text, object.box) / view.size.width) * 100}cqw`,
                    lineHeight: TEXT_LINE.height,
                    color: object.text ? `rgb(${TEXT_COLORS[object.color].map((value) => value * 255).join(" ")})` : "#6b6b6b",
                  }}
                >
                  {object.text || t("sign.new-text")}
                </div>
              )
            }
          </PageObjects>
        </EditorStage>
      </EditorLayout>
      {creating && (
        <SignatureDialog
          role={creating}
          made={made}
          onClose={() => setCreating(null)}
          onInsert={place}
          onSaveFailed={() => setSaveFailed(true)}
        />
      )}
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={startOver} />
    </>
  );
}
