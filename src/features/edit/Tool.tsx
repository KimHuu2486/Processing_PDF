import { Image as ImageIcon, Link, MousePointer2, Replace, Shapes, Type } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { formatPages } from "../../pdf/copyWarnings";
import { readDataOutput } from "../../pdf/jobData";
import { suffixedFileName } from "../../pdf/naming";
import { toJobErrorInfo } from "../../platform/errors";
import { useI18n } from "../../platform/i18n";
import type { Message } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import { EditorLayout } from "../../ui/layouts/EditorLayout";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { type Box, boxAround, centeredBox, findFreePlace, moveBox, type Point, type Size } from "../shared/editor/boxMath";
import { copyToPages, isSamePlace } from "../shared/editor/copyToPages";
import { EditorStage } from "../shared/editor/EditorStage";
import { boundsOf, type PageLine, quadOf } from "../shared/editor/pageLines";
import { PageObjects } from "../shared/editor/PageObjects";
import { loadPageTextFont, measurePageText } from "../shared/editor/pageText";
import { TEXT_LINE } from "../shared/editor/textLayout";
import { useEditorObjects } from "../shared/editor/useEditorObjects";
import { useEditorView } from "../shared/editor/useEditorView";
import { usePageLines } from "../shared/editor/usePageLines";
import { toInputFile } from "../shared/inputFile";
import { releaseSelectedImage } from "../shared/imageItems";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { routeOptionOrNone } from "../shared/routeParam";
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
import { type LineColors, readLineColors } from "./lineColors";
import { LinePicker } from "./LinePicker";
import { ObjectPanel } from "./ObjectPanel";
import type { Mode, Shape } from "./modes";
import {
  editsOf, hasEdits, isLinkComplete, LINE_MINIMUM, lineBox, type LineObject, linkObject, layText, type Placed, straighten, type TextObject,
} from "./objects";
import { LineDrawing, ObjectView } from "./ObjectView";
import { type EditInput, type EditMessages, editOperation, type LinkReport, message, readLinksOperation } from "./operation";
import { type Picture, readPicture } from "./picture";
import { StartPanel } from "./StartPanel";
import tool from "./tool";

const execution: Execution<EditInput> = { kind: "local", local: editOperation };
const parseReport = readDataOutput<LinkReport>;

/** Sizes of objects that are added without drawing, in points. */
const NEW_SIZE: Record<"shape" | "cover" | "link" | "picture", Size> = {
  shape: { width: 120, height: 80 },
  cover: { width: 160, height: 30 },
  link: { width: 160, height: 24 },
  picture: { width: 240, height: 240 },
};
const LINE_LENGTH = 120;
const TEXT_STYLE = { size: 14, color: "#000000", align: "left" } as const;
const SHAPE_STYLE = { line: "#c81e1e", fill: null, thickness: 2, opacity: 1 } as const;
const LINE_STYLE = { color: "#c81e1e", thickness: 2, opacity: 1 } as const;
/** Narrower ones were meant as a press. */
const TEXT_MINIMUM = 24;

export default function EditTool() {
  const { t, text } = useI18n<EditMessages>();
  const strings = useStrings();
  const [mode, setMode] = useState<Mode>(() => routeOptionOrNone("tool", ["link"] as const) ?? "select");
  const [shape, setShape] = useState<Shape>("rectangle");
  const [pictureError, setPictureError] = useState<Message | null>(null);
  const [isAsking, setAsking] = useState(false);
  const { source, admission, close } = usePdfSource();
  const reading = useFileReading(readLinksOperation, source?.file ?? null, parseReport);
  const editor = useEditorObjects<Placed>();
  const { objects, selected } = editor;
  const view = useEditorView(source, () => editor.select(null));
  const lines = usePageLines(view.preview.document, view.page, mode === "replace");
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_edited"));
  // Going back to the start undoes everything, so there is nothing to lose any more.
  const job = useToolJob(execution, { changes: [objects, name.fileName], hasEdits: editor.canUndo });
  const isLocked = job.isProcessing || reading.isReading;
  useMainFocus(source);
  // Early, so that it is there when the connection is lost.
  useEffect(() => void loadPageTextFont(), []);

  // The links of the file are objects like the new ones.
  const existing = reading.data?.links ?? [];
  const resetObjects = useRef(editor.reset);
  useEffect(() => {
    resetObjects.current = editor.reset;
  });
  useEffect(() => {
    if (reading.data) resetObjects.current(reading.data.links.map(linkObject));
  }, [reading.data]);

  const pictures = useRef<Picture[]>([]);
  useEffect(() => () => pictures.current.forEach(releaseSelectedImage), []);

  // A new text is there to be written, so the keyboard goes to its field.
  const textField = useRef<HTMLDivElement>(null);
  const [writingId, setWritingId] = useState<string | null>(null);
  useEffect(() => {
    if (!writingId) return;
    const timer = setTimeout(() => {
      const field = textField.current?.querySelector("textarea");
      field?.focus();
      field?.select();
    });
    return () => clearTimeout(timer);
  }, [writingId]);

  const header = useToolHeader(tool);
  const menu = useFullScreenMenu([], () => (job.isUnsaved ? setAsking(true) : startOver()));

  function startOver() {
    close();
    editor.reset();
    view.reset();
    name.reset();
    job.reset();
    setMode("select");
    setPictureError(null);
    pictures.current.forEach(releaseSelectedImage);
    pictures.current = [];
  }

  if (!source || reading.error) {
    return (
      <ToolPage tool={tool} isEmpty={!source} action={null}>
        <div className="grid min-w-0 gap-4">
          {source && <SourceFile source={source} onRemove={startOver} />}
          {reading.error && <StatusLine tone="error" text={text(reading.error.message)} />}
          <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
          <p className="text-sm text-text-2">{t("edit.intro")}</p>
        </div>
      </ToolPage>
    );
  }

  const { pageIndex, size: page } = view;
  const onThisPage = objects.filter((object) => object.pageIndex === pageIndex);
  const lay = <T extends Parameters<typeof layText>[0]>(object: T, on = page) => layText(object, on, measurePageText, t("edit.new-text"));
  const lastOf = <K extends Placed["kind"]>(...kinds: K[]) =>
    [...objects].reverse().find((object): object is Extract<Placed, { kind: K }> => (kinds as string[]).includes(object.kind));

  const add = (object: Placed) => {
    editor.add([object]);
    setMode("select");
    if (object.kind === "text") setWritingId(object.id);
  };
  const create = () => ({ id: crypto.randomUUID(), pageIndex });
  const addText = async (box: Box, hasFixedWidth: boolean) => {
    // The box is as wide as the text, which takes the right font to measure.
    await loadPageTextFont();
    const last = lastOf("text");
    const style = last && !last.cover ? { size: last.size, color: last.color, align: last.align } : TEXT_STYLE;
    add(lay({ ...create(), kind: "text", text: "", ...style, box, hasFixedWidth, lines: [], cover: null } satisfies TextObject));
  };
  const addShape = (box: Box) => {
    if (shape === "cover") return add({ ...create(), kind: "cover", box, color: lastOf("cover")?.color ?? "#ffffff" });
    if (shape === "line" || shape === "arrow") return;
    const last = lastOf("rectangle", "ellipse");
    const style = last ? { line: last.line, fill: last.fill, thickness: last.thickness, opacity: last.opacity } : SHAPE_STYLE;
    add({ ...create(), kind: shape, box, ...style });
  };
  const addLine = (from: Point, to: Point) =>
    add({ ...create(), kind: shape === "arrow" ? "arrow" : "line", ...lineBox(from, straighten(from, to), page), ...lineStyle } satisfies LineObject);
  const addLink = (box: Box) => add({ ...create(), kind: "link", box, opens: "web", address: "", page: 1, source: null });
  const lastLine = lastOf("line", "arrow");
  const lineStyle = lastLine ? { color: lastLine.color, thickness: lastLine.thickness, opacity: lastLine.opacity } : LINE_STYLE;
  const isLineMode = mode === "shape" && (shape === "line" || shape === "arrow");

  /** A press, or the button for those who do not draw. */
  const addAt = (point: Point | null) => {
    const middle = { x: page.width / 2, y: page.height / 2 };
    const place = (size: Size) => (point ? centeredBox(point, size, page) : findFreePlace(size, page, onThisPage.map(({ box }) => box)));
    if (mode === "text") {
      const { size } = lastOf("text") ?? TEXT_STYLE;
      const height = size * TEXT_LINE.height;
      const width = measurePageText(t("edit.new-text"), size);
      void addText(point ? moveBox({ x: point.x, y: point.y - height / 2, width, height }, 0, 0, page) : place({ width, height }), false);
    } else if (mode === "link") addLink(place(NEW_SIZE.link));
    else if (isLineMode) {
      const { x, y } = point ?? middle;
      const half = Math.min(LINE_LENGTH, page.width - 2 * LINE_MINIMUM) / 2;
      addLine({ x: x - half, y }, { x: x + half, y });
    } else if (mode === "shape") addShape(place(shape === "cover" ? NEW_SIZE.cover : NEW_SIZE.shape));
  };
  const addDrawn = (points: readonly Point[]) => {
    const [from, to] = [points[0], points[points.length - 1]];
    if (isLineMode) return addLine(from, to);
    const box = boxAround(from, to, page);
    if (mode === "text") return void addText(box.width >= TEXT_MINIMUM ? box : { ...box, width: 1 }, box.width >= TEXT_MINIMUM);
    if (Math.min(box.width, box.height) < 6) return addAt(from);
    if (mode === "link") addLink(box);
    else addShape(box);
  };
  const addPicture = async (file: File) => {
    setPictureError(null);
    try {
      const picture = await readPicture(file);
      if (!picture) return setPictureError(message("edit.image.type"));
      pictures.current.push(picture);
      const scale = Math.min(NEW_SIZE.picture.width / picture.width, NEW_SIZE.picture.height / picture.height, 0.75);
      const box = findFreePlace({ width: picture.width * scale, height: picture.height * scale }, page, onThisPage.map((object) => object.box));
      add({ ...create(), kind: "image", box, picture });
    } catch (error) {
      setPictureError(toJobErrorInfo(error).message);
    }
  };
  const replaceLine = async (line: PageLine) => {
    const { x, width } = boundsOf(quadOf(line));
    const { size, origin } = line;
    const place = { x: x - 0.05 * size, y: origin.y - size, width: width + 0.1 * size, height: 1.25 * size };
    const known = onThisPage.find((object) => object.kind === "text" && object.cover && isSamePlace(object.cover, place));
    if (known) {
      editor.select(known.id);
      return setMode("select");
    }
    await loadPageTextFont();
    const colors = await view.preview.document!.getPage(view.page)
      .then((proxy) => readLineColors(proxy, place))
      .catch((): LineColors => ({ ink: "#000000", paper: "#ffffff" }));
    add(lay({
      ...create(), kind: "text", text: line.text, size, color: colors.ink, align: "left", hasFixedWidth: false, lines: [],
      box: { x, y: origin.y - TEXT_LINE.baseline * size, width, height: size }, cover: { ...place, color: colors.paper },
    } satisfies TextObject));
  };

  const change = (object: Placed, patch: object, group?: string) => {
    const next = { ...object, ...patch } as Placed;
    editor.change(object.id, next.kind === "text" ? lay(next) : patch, group);
  };
  const move = (object: Placed, box: Box, group?: string) => {
    if (object.kind !== "text") return editor.change(object.id, { box }, group);
    const isResized = Math.abs(box.width - object.box.width) > 0.01;
    if (isResized) editor.change(object.id, lay({ ...object, hasFixedWidth: true, box: { ...box, y: object.box.y } }), group);
    else if (Math.abs(box.height - object.box.height) <= 0.01) editor.change(object.id, { box }, group);
  };
  const addToAllPages = async (object: Placed) => {
    if (!view.preview.document) return;
    const copies = await copyToPages(view.preview.document, object, objects.filter(({ kind }) => kind === object.kind));
    editor.add(copies.map((copy) => (copy.kind === "link" ? { ...copy, source: null } : copy)));
    editor.select(object.id);
  };
  const showChange = (changedPage: number | null) => {
    if (changedPage !== null) view.setPage(changedPage + 1);
  };
  const select = (id: string | null) => {
    setWritingId(null);
    editor.select(id);
    if (id !== null) setMode("select");
  };
  const changeMode = (next: Mode) => {
    // The choice waits while the file is still being read.
    if (job.isProcessing) return;
    editor.select(null);
    setPictureError(null);
    setMode(next);
  };

  const edits = editsOf(objects, existing);
  const run = () => {
    // Phones need the room for the result.
    editor.select(null);
    setMode("select");
    job.run({ file: toInputFile(source), ...edits, outputName: name.fileName });
  };
  const missing = () => {
    const blank = objects.find((object) => object.kind === "text" && !object.text.trim());
    if (blank) return t("edit.missing-text", { page: blank.pageIndex + 1 });
    const open = objects.find((object) => object.kind === "link" && !isLinkComplete(object));
    if (open) return t("edit.missing-link", { page: open.pageIndex + 1 });
    return hasEdits(edits) ? undefined : t("edit.missing");
  };

  const labelOf = (object: Placed): string => {
    if (object.kind === "text") return object.text.trim() ? t("edit.mark.text", { text: object.text }) : t("edit.mark.empty-text");
    if (object.kind === "link") {
      const target = object.opens === null
        ? t("edit.mark.link-other")
        : object.opens === "page" ? t("edit.mark.link-page", { page: object.page }) : object.address.trim() || t("edit.mark.link-none");
      return t("edit.mark.link", { target });
    }
    const number = objects.filter(({ kind }) => kind === object.kind).indexOf(object) + 1;
    return t("edit.mark.numbered", { name: t(`edit.title.${object.kind}`), number });
  };
  const added = objects.filter((object) => object.kind !== "link" || !object.source);
  const replaceable = lines?.filter(({ direction }) => direction.x > 0.999) ?? null;
  const covers = onThisPage.flatMap((object) => (object.kind === "text" && object.cover ? [{ id: object.id, ...object.cover }] : []));
  const canDraw = !isLocked && (mode === "text" || mode === "shape" || mode === "link");

  const properties = () => {
    if (isLocked) return null;
    if (selected) {
      return {
        title: t(selected.kind === "text" && selected.cover ? "edit.title.replace" : `edit.title.${selected.kind}`),
        onClose: () => select(null),
        content: (
          <ObjectPanel
            key={selected.id}
            object={selected}
            page={page}
            pageCount={source.pageCount}
            onChange={(patch, group) => change(selected, patch, group)}
            onPlace={(box) => move(selected, box, `fields-${selected.id}`)}
            onRemove={() => editor.remove(selected.id)}
            onAddToAll={
              source.pageCount > 1 && !(selected.kind === "text" && selected.cover) ? () => void addToAllPages(selected) : undefined
            }
            textRef={textField}
          />
        ),
      };
    }
    if (mode === "select") return null;
    return {
      title: t(`edit.tool.${mode}`),
      onClose: () => setMode("select"),
      content: (
        <StartPanel
          mode={mode}
          shape={shape}
          onShapeChange={setShape}
          onAddInMiddle={() => addAt(null)}
          onPicture={(file) => void addPicture(file)}
          pictureError={pictureError}
          lineCount={replaceable && replaceable.length}
        />
      ),
    };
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
          { id: "select", label: t("core.editor.select"), icon: MousePointer2 },
          { id: "text", label: t("edit.tool.text"), icon: Type },
          { id: "image", label: t("edit.tool.image"), icon: ImageIcon },
          { id: "shape", label: t("edit.tool.shape"), icon: Shapes },
          { id: "link", label: t("edit.tool.link"), icon: Link },
          { id: "replace", label: t("edit.tool.replace"), icon: Replace },
        ]}
        activeTool={mode}
        onToolChange={(id) => changeMode(id as Mode)}
        properties={properties()}
        settings={{
          title: strings.options,
          content: (
            <>
              {reading.data?.isSigned && <StatusLine tone="warning" text={t("edit.signed")} />}
              <p className="text-sm text-text-2">
                {added.length > 0
                  ? t("edit.count", { count: added.length, pages: formatPages(added.map((object) => object.pageIndex + 1)) })
                  : t("edit.count-none")}
              </p>
              {existing.length > 0 && <p className="text-sm text-text-2">{t("edit.links", { count: existing.length })}</p>}
              <OutputNameField name={name} isDisabled={isLocked} />
              <p className="text-sm text-text-2">{t("edit.intro")}</p>
            </>
          ),
        }}
        action={
          <JobAction
            tool={tool}
            job={job}
            label={t("edit.submit")}
            missing={reading.isReading ? t("edit.reading") : missing()}
            status={reading.data?.isSigned ? { text: t("edit.signed"), tone: "warning" } : undefined}
            onRun={run}
            doneTitle={t("edit.done")}
            onStartOver={startOver}
          />
        }
      >
        <EditorStage view={view}>
          {covers.map(({ id, color, x, y, width, height }) => (
            <div
              key={id}
              className="pointer-events-none absolute"
              style={{
                backgroundColor: color, left: `${(x / page.width) * 100}%`, top: `${(y / page.height) * 100}%`,
                width: `${(width / page.width) * 100}%`, height: `${(height / page.height) * 100}%`,
              }}
            />
          ))}
          <PageObjects
            page={page}
            objects={onThisPage}
            selectedId={selected?.id ?? null}
            onSelect={select}
            onChange={(id, box, group) => move(objects.find((object) => object.id === id)!, box, group)}
            onRemove={editor.remove}
            label={labelOf}
            keepsAspect={({ kind }) => kind === "image"}
            minimum={({ kind }) => (kind === "line" || kind === "arrow" ? LINE_MINIMUM : kind === "text" ? 12 : 6)}
            onPress={canDraw ? addAt : undefined}
            trace={canDraw ? {
              onEnd: addDrawn,
              preview: (points) => {
                const [from, to] = [points[0], points[points.length - 1]];
                if (isLineMode) {
                  return (
                    <svg viewBox={`0 0 ${page.width} ${page.height}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
                      <LineDrawing from={from} to={straighten(from, to)} line={{ kind: shape === "arrow" ? "arrow" : "line", ...lineStyle }} />
                    </svg>
                  );
                }
                const { x, y, width, height } = boxAround(from, to, page);
                return (
                  <div
                    className="pointer-events-none absolute border-2 border-(--select) bg-(--select)/10"
                    style={{
                      left: `${(x / page.width) * 100}%`, top: `${(y / page.height) * 100}%`,
                      width: `${(width / page.width) * 100}%`, height: `${(height / page.height) * 100}%`,
                    }}
                  />
                );
              },
            } : undefined}
            isDisabled={isLocked}
          >
            {(object) => <ObjectView object={object} page={page} placeholder={t("edit.new-text")} />}
          </PageObjects>
          {mode === "replace" && !isLocked && replaceable && (
            <LinePicker lines={replaceable} page={page} onPick={(line) => void replaceLine(line)} />
          )}
        </EditorStage>
      </EditorLayout>
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={startOver} />
    </>
  );
}
