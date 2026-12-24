import { Highlighter, MessageSquareText, MousePointer2, Pencil, Strikethrough, Underline } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { readDataOutput } from "../../pdf/jobData";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { EditorLayout } from "../../ui/layouts/EditorLayout";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { useHasNoSidePanel } from "../../ui/lib/useMediaQuery";
import { Dialog } from "../../ui/primitives/Dialog";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { TextField } from "../../ui/primitives/TextField";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { type Box, boxAround, centeredBox, findFreePlace, type Point } from "../shared/editor/boxMath";
import { EditorStage } from "../shared/editor/EditorStage";
import { boundsOf, caretAt, type Quad, quadsBetween, wordAt } from "../shared/editor/pageLines";
import { PageObjects } from "../shared/editor/PageObjects";
import { useEditorObjects } from "../shared/editor/useEditorObjects";
import { useEditorView } from "../shared/editor/useEditorView";
import { usePageLines } from "../shared/editor/usePageLines";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { SourceFile } from "../shared/SourceFile";
import { StartOverDialog } from "../shared/StartOverDialog";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileReading } from "../shared/useFileReading";
import { useMainFocus } from "../shared/useMainFocus";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useFullScreenMenu, useToolHeader } from "../shared/useToolHeader";
import { useToolJob } from "../shared/useToolJob";
import { NOTE_SIZE, simplifyStroke } from "./markGeometry";
import { MarkList } from "./MarkList";
import {
  areaQuad, changesOf, hiddenIds, INK_MINIMUM, isRedrawn, kindOf, type Mark, markOf, type Markup, placeQuads, placeStrokes, shapeOfMark,
  strokesOf, type Style,
} from "./marks";
import { MarkView } from "./MarkView";
import { type AnnotateInput, type AnnotateMessages, annotateOperation, type AnnotationReport, readAnnotationsOperation } from "./operation";
import { MarkPanel, StartPanel, type Target, type Tool } from "./panels";
import { type FoundText, SearchDialog } from "./SearchDialog";
import tool from "./tool";

const execution: Execution<AnnotateInput> = { kind: "local", local: annotateOperation };
const parseReport = readDataOutput<AnnotationReport>;

const STYLES: Readonly<Record<Tool, Style>> = {
  highlight: { color: "#ffe14d", opacity: 1, thickness: 1 },
  underline: { color: "#1a7f37", opacity: 1, thickness: 1 },
  strikeout: { color: "#c81e1e", opacity: 1, thickness: 1 },
  ink: { color: "#1a3fa0", opacity: 1, thickness: 2 },
  note: { color: "#ffe14d", opacity: 1, thickness: 1 },
};
const NEW_AREA = { width: 160, height: 24 };
const NOTE_BOX = { width: NOTE_SIZE, height: NOTE_SIZE };
/** Strokes closer than this to a drawing belong to it, such as the letters of a word. In points. */
const SAME_DRAWING = 40;
/** How far from a word a press still means it, in points. */
const WORD_REACH = 10;

const isMarkup = (mode: Tool | "select"): mode is Markup => mode === "highlight" || mode === "underline" || mode === "strikeout";

export default function AnnotateTool() {
  const { t, text } = useI18n<AnnotateMessages>();
  const strings = useStrings();
  const isNarrow = useHasNoSidePanel();
  const [mode, setMode] = useState<Tool | "select">("select");
  const [styles, setStyles] = useState(STYLES);
  const [target, setTarget] = useState<Target>("text");
  const [author, setAuthor] = useState("");
  const [isSearching, setSearching] = useState(false);
  const [isListing, setListing] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [foundCount, setFoundCount] = useState<number | null>(null);
  /** The drawing that more strokes can join. */
  const [drawingId, setDrawingId] = useState<string | null>(null);
  const { source, admission, close } = usePdfSource();
  const reading = useFileReading(readAnnotationsOperation, source?.file ?? null, parseReport);
  const editor = useEditorObjects<Mark>();
  const { objects: marks, selected } = editor;
  const view = useEditorView(source, () => editor.select(null));
  const lines = usePageLines(view.preview.document, view.page, isMarkup(mode));
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_annotated"));
  // Going back to the start undoes everything, so there is nothing to lose any more.
  const job = useToolJob(execution, { changes: [marks, author, name.fileName], hasEdits: editor.canUndo });
  const isLocked = job.isProcessing || reading.isReading;
  useMainFocus(source);

  // The annotations of the file are objects like the new ones.
  const existing = reading.data?.annotations ?? [];
  const resetMarks = useRef(editor.reset);
  useEffect(() => {
    resetMarks.current = editor.reset;
  });
  useEffect(() => {
    if (reading.data) resetMarks.current(reading.data.annotations.map(markOf));
  }, [reading.data]);

  // A new note is there to be written, so the keyboard goes to its field.
  const textField = useRef<HTMLDivElement>(null);
  const [writingId, setWritingId] = useState<string | null>(null);
  useEffect(() => {
    if (!writingId) return;
    const timer = setTimeout(() => textField.current?.querySelector("textarea")?.focus());
    return () => clearTimeout(timer);
  }, [writingId]);

  const header = useToolHeader(tool);
  const menu = useFullScreenMenu(
    isNarrow && source
      ? [{ id: "marks", items: [{ id: "list", label: t("annotate.list"), isDisabled: isLocked, onAction: () => setListing(true) }] }]
      : [],
    () => (job.isUnsaved ? setAsking(true) : startOver()),
  );

  function startOver() {
    close();
    editor.reset();
    view.reset();
    name.reset();
    job.reset();
    setMode("select");
    setStyles(STYLES);
    setTarget("text");
    setFoundCount(null);
  }

  if (!source || reading.error) {
    return (
      <ToolPage tool={tool} isEmpty={!source} action={null}>
        <div className="grid min-w-0 gap-4">
          {source && <SourceFile source={source} onRemove={startOver} />}
          {reading.error && <StatusLine tone="error" text={text(reading.error.message)} />}
          <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
          <p className="text-sm text-text-2">{t("annotate.intro")}</p>
        </div>
      </ToolPage>
    );
  }

  const { pageIndex, size: page } = view;
  const onThisPage = marks.filter((mark) => mark.pageIndex === pageIndex);
  const isArea = target === "area" || lines?.length === 0;
  const base = (kind: Tool) => ({ id: crypto.randomUUID(), pageIndex, contents: "", source: null, ...styles[kind] });

  /** Marks leave their tool active, for the next one. */
  const addQuads = (kind: Markup, places: readonly FoundText[]) => {
    editor.add(places.map((place) => ({ ...base(kind), pageIndex: place.pageIndex, kind, ...placeQuads(place.quads) })));
    editor.select(null);
  };
  const addNote = (box: Box) => {
    const note: Mark = { ...base("note"), kind: "note", box };
    editor.add([note]);
    setMode("select");
    setWritingId(note.id);
  };
  const addStroke = (points: readonly Point[]) => {
    const stroke = simplifyStroke(points, 0.25);
    const drawing = marks.find((mark) => mark.id === drawingId);
    if (drawing?.kind === "ink" && drawing.pageIndex === pageIndex) {
      const { box } = drawing;
      const near = boundsOf(stroke);
      const isNear = near.x < box.x + box.width + SAME_DRAWING && box.x < near.x + near.width + SAME_DRAWING &&
        near.y < box.y + box.height + SAME_DRAWING && box.y < near.y + near.height + SAME_DRAWING;
      if (isNear) return editor.change(drawing.id, placeStrokes([...strokesOf(drawing), stroke]));
    }
    const added: Mark = { ...base("ink"), kind: "ink", ...placeStrokes([stroke]) };
    editor.add([added]);
    editor.select(null);
    setDrawingId(added.id);
  };

  const quadsFor = (points: readonly Point[]): Quad[] => {
    const [from, to] = [points[0], points[points.length - 1]];
    if (isArea) {
      const box = boxAround(from, to, page);
      return Math.min(box.width, box.height) >= 3 ? [areaQuad(box)] : [];
    }
    const [start, end] = lines ? [caretAt(lines, from), caretAt(lines, to)] : [null, null];
    return lines && start && end ? quadsBetween(lines, start, end) : [];
  };
  const addTraced = (points: readonly Point[]) => {
    if (mode === "ink") return addStroke(points);
    if (mode === "note") return addNote(centeredBox(points[points.length - 1], NOTE_BOX, page));
    if (!isMarkup(mode)) return;
    const quads = quadsFor(points);
    if (quads.length > 0) addQuads(mode, [{ pageIndex, quads }]);
  };
  /** A press, or the button for those who do not drag. */
  const addAt = (point: Point | null) => {
    if (mode === "ink") return point ? addStroke([point]) : undefined;
    const size = mode === "note" ? NOTE_BOX : NEW_AREA;
    const place = () => (point ? centeredBox(point, size, page) : findFreePlace(size, page, onThisPage.map(({ box }) => box)));
    if (mode === "note") return addNote(place());
    if (!isMarkup(mode)) return;
    const quad = isArea ? areaQuad(place()) : point && lines ? wordAt(lines, point, WORD_REACH) : null;
    if (quad) addQuads(mode, [{ pageIndex, quads: [quad] }]);
  };
  const addFound = (kind: Markup, places: FoundText[]) => {
    addQuads(kind, places);
    setSearching(false);
    setMode("select");
    setFoundCount(places.length);
    view.setPage(places[0].pageIndex + 1);
  };

  const showChange = (changedPage: number | null) => {
    setFoundCount(null);
    if (changedPage !== null) view.setPage(changedPage + 1);
  };
  const select = (id: string | null) => {
    setWritingId(null);
    editor.select(id);
    if (id !== null) setMode("select");
  };
  const changeMode = (next: Tool | "select") => {
    // The choice waits while the file is still being read.
    if (job.isProcessing) return;
    editor.select(null);
    setDrawingId(null);
    setFoundCount(null);
    setMode(next);
  };
  const show = (mark: Mark) => {
    setListing(false);
    view.setPage(mark.pageIndex + 1);
    select(mark.id);
  };
  const removeMark = (id: string) => {
    if (!marks.find((mark) => mark.id === id)?.source?.isLocked) editor.remove(id);
  };

  const changes = changesOf(marks, existing);
  const run = () => {
    // Phones need the room for the result.
    editor.select(null);
    setMode("select");
    setFoundCount(null);
    job.run({ file: toInputFile(source), ...changes, author, outputName: name.fileName });
  };
  const missing = () => {
    if (reading.isReading) return t("annotate.reading");
    // An empty note of the file was like that before.
    const blank = marks.find((mark) => mark.kind === "note" && !mark.contents.trim() && mark.contents !== mark.source?.contents);
    if (blank) return t("annotate.missing-note", { page: blank.pageIndex + 1 });
    return changes.added.length + changes.changed.length + changes.removed.length > 0 ? undefined : t("annotate.missing");
  };

  const numbers = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const mark of marks) {
    const kind = kindOf(mark);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    numbers.set(mark.id, counts.get(kind)!);
  }
  const labelOf = (mark: Mark) => {
    const params = { name: t(`annotate.kind.${kindOf(mark)}`), number: numbers.get(mark.id) ?? 0 };
    const comment = mark.contents.trim();
    return comment ? t("annotate.mark.comment", { ...params, text: comment }) : t("annotate.mark.numbered", params);
  };
  const status = () => {
    if (foundCount !== null) return { text: t("annotate.search.found", { count: foundCount }) };
    return reading.data?.isSigned ? { text: t("annotate.signed"), tone: "warning" as const } : undefined;
  };
  const list = <MarkList marks={marks} labelOf={labelOf} onSelect={show} />;

  const properties = () => {
    if (isLocked) return null;
    if (selected) {
      return {
        title: t(`annotate.kind.${kindOf(selected)}`),
        onClose: () => select(null),
        content: (
          <MarkPanel
            key={selected.id}
            mark={selected}
            page={page}
            onChange={(patch, group) => editor.change(selected.id, patch, group)}
            onPlace={(box) => editor.change(selected.id, { box }, `fields-${selected.id}`)}
            onRemove={() => removeMark(selected.id)}
            textRef={textField}
          />
        ),
      };
    }
    if (mode === "select") return null;
    return {
      title: t(`annotate.tool.${mode}`),
      onClose: () => changeMode("select"),
      content: (
        <StartPanel
          key={mode}
          tool={mode}
          style={styles[mode]}
          onStyleChange={(patch) => {
            setStyles({ ...styles, [mode]: { ...styles[mode], ...patch } });
            // One drawing has one colour and thickness.
            setDrawingId(null);
          }}
          target={target}
          onTargetChange={setTarget}
          hasText={lines && lines.length > 0}
          onSearch={() => setSearching(true)}
          onAddInMiddle={() => addAt(null)}
        />
      ),
    };
  };
  const canDraw = !isLocked && mode !== "select" && (!isMarkup(mode) || lines !== null);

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
          { id: "select", label: t("core.editor.select"), icon: MousePointer2 },
          { id: "highlight", label: t("annotate.tool.highlight"), icon: Highlighter },
          { id: "ink", label: t("annotate.tool.ink"), icon: Pencil },
          { id: "note", label: t("annotate.tool.note"), icon: MessageSquareText },
          { id: "underline", label: t("annotate.tool.underline"), icon: Underline },
          { id: "strikeout", label: t("annotate.tool.strikeout"), icon: Strikethrough },
        ]}
        activeTool={mode}
        onToolChange={(id) => changeMode(id as Tool | "select")}
        properties={properties()}
        settings={{
          title: strings.options,
          content: (
            <>
              {reading.data?.isSigned && <StatusLine tone="warning" text={t("annotate.signed")} />}
              <TextField
                label={t("annotate.name")} help={t("annotate.name-help")} value={author} onChange={setAuthor}
                autoComplete="name" isDisabled={isLocked}
              />
              <OutputNameField name={name} isDisabled={isLocked} />
              <p className="text-sm text-text-2">{t("annotate.intro")}</p>
              {!isNarrow && (
                <section aria-label={t("annotate.list")} className="grid gap-2">
                  <h3 className="font-semibold">{t("annotate.list")}</h3>
                  {list}
                </section>
              )}
            </>
          ),
        }}
        action={
          <JobAction
            tool={tool}
            job={job}
            label={t("annotate.submit")}
            missing={missing()}
            status={status()}
            onRun={run}
            doneTitle={t("annotate.done")}
            onStartOver={startOver}
          />
        }
      >
        <EditorStage view={view} hiddenAnnotations={hiddenIds(marks, existing, pageIndex)}>
          {onThisPage.map((mark) => {
            // The picture of the page shows the others already.
            const shape = mark.kind === "note" || isRedrawn(mark) ? shapeOfMark(mark) : null;
            return shape && <MarkView key={mark.id} shape={shape} page={page} />;
          })}
          <PageObjects
            page={page}
            objects={onThisPage}
            selectedId={selected?.id ?? null}
            onSelect={select}
            onChange={(id, box, group) => editor.change(id, { box }, group)}
            onRemove={removeMark}
            label={labelOf}
            mobility={({ kind }) => (kind === "other" ? "fixed" : kind === "note" ? "fixed-size" : "free")}
            minimum={({ kind }) => (kind === "ink" ? INK_MINIMUM : 3)}
            onPress={canDraw ? addAt : undefined}
            trace={canDraw ? {
              onEnd: addTraced,
              preview: (points) => {
                const style = styles[mode as Tool];
                const drawn = mode === "ink"
                  ? { kind: "ink" as const, ...placeStrokes([points]) }
                  : isMarkup(mode) && quadsFor(points).length > 0 ? { kind: mode, ...placeQuads(quadsFor(points)) } : null;
                // Colours do not mix with the page here, so a highlight lets its text through instead.
                const opacity = mode === "highlight" ? style.opacity * 0.5 : style.opacity;
                const shape = drawn && shapeOfMark({ ...base(mode as Tool), ...drawn, opacity } as Mark);
                return shape && <MarkView shape={shape} page={page} />;
              },
            } : undefined}
            isDisabled={isLocked}
          >
            {/* The picture of the page can lack these, so their place is shown instead. */}
            {(mark) => mark.kind === "other" && !mark.source?.hasLook && (
              <div className="size-full border border-dashed border-(--select) bg-(--select)/10" />
            )}
          </PageObjects>
        </EditorStage>
      </EditorLayout>
      {isSearching && (
        <SearchDialog
          document={view.preview.document}
          kind={isMarkup(mode) ? mode : "highlight"}
          onClose={() => setSearching(false)}
          onFound={addFound}
        />
      )}
      {isNarrow && (
        <Dialog title={t("annotate.list")} isOpen={isListing} onOpenChange={setListing} kind="sheet">{list}</Dialog>
      )}
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={startOver} />
    </>
  );
}
