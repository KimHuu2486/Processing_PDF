import { ArrowDownUp, FilePlus, MoveRight, RotateCw, Trash2, Undo } from "lucide-react";
import { useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import type { PageRotation } from "../../pdf/types";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { MoveDialog } from "../../ui/pages/MoveDialog";
import { moveBlock } from "../../ui/pages/pageGridMath";
import type { SelectionAction } from "../../ui/pages/SelectionBar";
import type { StatusLineProps } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { toInputFile } from "../shared/inputFile";
import { PageGridScreen } from "../shared/PageGridScreen";
import { routeOption } from "../shared/routeParam";
import { useHistory } from "../shared/useHistory";
import { useOutputName } from "../shared/useOutputName";
import { usePageGrid } from "../shared/usePageGrid";
import { useToolJob } from "../shared/useToolJob";
import { InsertDialog } from "./InsertDialog";
import { MAX_BLANK_PAGES, organizeOperation, type OrganizeInput, type OrganizeMessages } from "./operation";
import tool from "./tool";

const execution: Execution<OrganizeInput> = { kind: "local", local: organizeOperation };

interface Page {
  id: string;
  /** For a blank page, the page whose size it has. */
  pageIndex: number;
  rotation: PageRotation;
  isBlank?: boolean;
}

const makePages = (count: number): readonly Page[] =>
  Array.from({ length: count }, (_, pageIndex) => ({ id: `page-${pageIndex}`, pageIndex, rotation: 0 }));

export default function OrganizeTool() {
  const { t } = useI18n<OrganizeMessages>();
  const strings = useStrings();
  const history = useHistory<readonly Page[]>([]);
  const pages = history.present;
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState<StatusLineProps>();
  const [dialog, setDialog] = useState<"move" | "insert" | null>(null);
  const input = usePageGrid(({ pageCount }) => {
    const opened = makePages(pageCount);
    history.reset(opened);
    setSelected(new Set());
    setStatus(undefined);
    const action = routeOption("action", ["none", "insert", "reverse"]);
    if (action === "insert") setDialog("insert");
    if (action === "reverse") history.change([...opened].reverse());
  });
  const { source } = input;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_organized"));
  const isEdited =
    source !== null &&
    (pages.length !== source.pageCount ||
      pages.some(({ pageIndex, rotation, isBlank }, index) => isBlank || pageIndex !== index || rotation !== 0));
  const job = useToolJob(execution, { changes: [pages, name.fileName], hasEdits: isEdited });
  const isLocked = job.isProcessing;

  const screenPages = useMemo(
    () =>
      pages.map((page) => ({
        ...page,
        original: page.isBlank ? undefined : page.pageIndex + 1,
        note: page.isBlank ? t("organize.blank") : undefined,
      })),
    [pages, t],
  );
  const ids = pages.filter(({ id }) => selected.has(id)).map(({ id }) => id);

  function change(next: readonly Page[]) {
    // A running job already has its pages.
    if (isLocked) return;
    setStatus(undefined);
    history.change(next);
  }

  function undo() {
    setStatus(undefined);
    history.undo();
  }

  const done = (text: string) => setStatus({ text, action: { label: strings.undo, onAction: undo } });
  const move = (moved: readonly string[], index: number) => change(moveBlock(pages, new Set(moved), index));

  const rotate = (turned: readonly string[]) =>
    change(
      pages.map((page) =>
        turned.includes(page.id)
          ? { ...page, rotation: ((page.rotation + 90) % 360) as PageRotation }
          : page,
      ),
    );

  function remove(removed: readonly string[]) {
    if (isLocked) return;
    const kept = pages.filter(({ id }) => !removed.includes(id));
    if (kept.every(({ isBlank }) => isBlank)) {
      setStatus({ tone: "error", text: t("organize.error.last-page") });
      return;
    }
    change(kept);
    setSelected(new Set());
    done(t("organize.deleted", { count: removed.length }));
  }

  function insert(count: number, after: number) {
    if (pages.filter(({ isBlank }) => isBlank).length + count > MAX_BLANK_PAGES) {
      setStatus({ tone: "error", text: t("organize.error.too-many-blank", { max: MAX_BLANK_PAGES }) });
      return;
    }
    const { pageIndex, rotation } = pages[Math.max(0, after - 1)];
    const blank = Array.from({ length: count }, (): Page => ({
      id: `blank-${crypto.randomUUID()}`,
      pageIndex,
      rotation,
      isBlank: true,
    }));
    change([...pages.slice(0, after), ...blank, ...pages.slice(after)]);
    done(t("organize.inserted", { count }));
  }

  function reverse() {
    change([...pages].reverse());
    done(t("organize.reversed"));
  }

  function startOver() {
    input.close();
    history.reset([]);
    setSelected(new Set());
    setStatus(undefined);
    name.reset();
    job.reset();
  }

  const insertAction: SelectionAction = {
    id: "insert",
    label: t("organize.insert"),
    icon: FilePlus,
    isDisabled: isLocked,
    onAction: () => setDialog("insert"),
  };
  const actions: SelectionAction[] =
    ids.length === 0
      ? [insertAction]
      : [
          {
            id: "move",
            label: t("organize.move"),
            icon: MoveRight,
            isDisabled: isLocked,
            onAction: () => setDialog("move"),
          },
          {
            id: "rotate",
            label: t("organize.rotate"),
            icon: RotateCw,
            isDisabled: isLocked,
            onAction: () => rotate(ids),
          },
          insertAction,
          {
            id: "delete",
            label: t("organize.delete"),
            icon: Trash2,
            tone: "danger",
            isDisabled: isLocked,
            onAction: () => remove(ids),
          },
        ];

  const closeDialog = () => setDialog(null);
  const lastSelected = pages.findIndex(({ id }) => id === ids.at(-1));
  return (
    <>
      <PageGridScreen
        tool={tool}
        input={input}
        pages={screenPages}
        selected={selected}
        onSelectedChange={setSelected}
        onMove={move}
        onRotate={rotate}
        onDelete={remove}
        actions={actions}
        history={{
          canUndo: history.canUndo && !isLocked,
          canRedo: history.canRedo && !isLocked,
          onUndo: undo,
          onRedo: () => {
            setStatus(undefined);
            history.redo();
          },
        }}
        menu={[
          {
            id: "pages",
            items: [
              {
                id: "reverse",
                label: t("organize.reverse"),
                icon: ArrowDownUp,
                isDisabled: pages.length < 2 || isLocked,
                onAction: reverse,
              },
              {
                id: "restore",
                label: t("organize.restore"),
                icon: Undo,
                isDisabled: !isEdited || isLocked,
                onAction: () => source && change(makePages(source.pageCount)),
              },
            ],
          },
        ]}
        name={name}
        job={job}
        label={t("organize.submit")}
        status={status}
        onRun={() =>
          source &&
          job.run({
            file: toInputFile(source),
            pages: pages.map(({ pageIndex, rotation, isBlank }) => ({ pageIndex, rotation, isBlank })),
            outputName: name.fileName,
          })
        }
        doneTitle={t("organize.done", { count: pages.length })}
        onStartOver={startOver}
      />
      <MoveDialog
        isOpen={dialog === "move"}
        onOpenChange={closeDialog}
        pageCount={pages.length}
        onMove={(after) => move(ids, after)}
      />
      <InsertDialog
        isOpen={dialog === "insert"}
        onOpenChange={closeDialog}
        pageCount={pages.length}
        suggested={lastSelected < 0 ? pages.length : lastSelected + 1}
        onInsert={insert}
      />
    </>
  );
}
